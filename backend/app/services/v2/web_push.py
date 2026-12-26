"""Deliver incident notifications to browser push subscriptions."""
from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import ipaddress
import json
import logging
import socket
from urllib.parse import urlsplit

import requests
from pywebpush import WebPushException, webpush
from sqlalchemy import or_, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.models.push_subscription import PushSubscription
from app.models.user import User
from app.models.v2 import Household, HouseholdMember, Organization, OrganizationMember, UserSessionV2
from app.services.v2.push_payloads import IncidentAlert, build_incident_copy
from app.services.v2.push_service import mobile_push_service


logger = logging.getLogger(__name__)
_BROWSER_PUSH_HOSTS = {"fcm.googleapis.com", "web.push.apple.com", "updates.push.services.mozilla.com"}


def web_push_endpoint_host(endpoint: str) -> str | None:
    try:
        parsed = urlsplit(endpoint)
        host = parsed.hostname
        if (
            parsed.scheme != "https" or not host or parsed.username is not None or parsed.password is not None
            or parsed.port not in (None, 443) or parsed.fragment or not parsed.path.startswith("/")
        ):
            return None
    except ValueError:
        return None
    if host in _BROWSER_PUSH_HOSTS or host in settings.web_push_extra_hosts:
        return host
    if host.endswith(".notify.windows.com") or host.endswith(".push.apple.com"):
        return host
    return None


class _BrowserPushSession(requests.Session):
    def send(self, request, **kwargs):
        host = web_push_endpoint_host(request.url)
        if host is None:
            raise requests.RequestException("Unapproved browser push host")
        addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        if not addresses or any(not ipaddress.ip_address(result[4][0]).is_global for result in addresses):
            raise requests.RequestException("Browser push host did not resolve publicly")
        kwargs["allow_redirects"] = False
        return super().send(request, **kwargs)


def _deliver_browser_push(session_factory, subscriptions: list, payload: str) -> None:
    valid_subs = [sub for sub in subscriptions if web_push_endpoint_host(sub.endpoint) is not None]
    if not valid_subs or not (settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY):
        return

    def _send_one(subscription) -> int | None:
        with _BrowserPushSession() as http:
            http.trust_env = False
            try:
                webpush(
                    subscription_info={"endpoint": subscription.endpoint,
                                       "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth}},
                    data=payload,
                    vapid_private_key=settings.VAPID_PRIVATE_KEY,
                    vapid_claims={"sub": settings.VAPID_SUBJECT},
                    ttl=300,
                    timeout=5,
                    requests_session=http,
                )
            except WebPushException as error:
                if error.response is not None and error.response.status_code in (404, 410):
                    return subscription.id
                logger.warning("Browser push rejected for subscription %s", subscription.id)
            except (requests.RequestException, OSError, ValueError):
                logger.warning("Browser push unavailable for subscription %s", subscription.id)
        return None

    with ThreadPoolExecutor(max_workers=min(8, len(valid_subs))) as pool:
        expired = [sub_id for sub_id in pool.map(_send_one, valid_subs) if sub_id is not None]
    if expired:
        with session_factory() as db, db.begin():
            db.execute(update(PushSubscription).where(PushSubscription.id.in_(expired)).values(is_active=False))


def _active_web_sub_filter():
    active_session = (
        select(UserSessionV2.id)
        .where(
            UserSessionV2.user_id == PushSubscription.user_id,
            UserSessionV2.family_id == PushSubscription.session_family_id,
            UserSessionV2.revoked_at.is_(None),
            UserSessionV2.expires_at > datetime.now(timezone.utc),
        )
        .exists()
    )
    return or_(PushSubscription.session_family_id.is_(None), active_session)


def _list_family_subscriptions(db: Session, household_id: int) -> list:
    return db.execute(
        select(PushSubscription.id, PushSubscription.endpoint, PushSubscription.p256dh, PushSubscription.auth)
        .join(HouseholdMember, HouseholdMember.user_id == PushSubscription.user_id)
        .join(User, User.id == HouseholdMember.user_id)
        .where(
            HouseholdMember.household_id == household_id,
            User.is_active.is_(True),
            PushSubscription.is_active.is_(True),
            _active_web_sub_filter(),
        )
    ).all()


def _notify_browsers(session_factory, alert: IncidentAlert) -> None:
    if not (settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY):
        return
    with session_factory() as db:
        family_subs = _list_family_subscriptions(db, alert.household_id)
        org_subs = db.execute(
            select(PushSubscription.id, PushSubscription.endpoint, PushSubscription.p256dh, PushSubscription.auth)
            .join(OrganizationMember, OrganizationMember.user_id == PushSubscription.user_id)
            .join(Organization, Organization.id == OrganizationMember.organization_id)
            .join(Household, Household.organization_id == Organization.id)
            .join(User, User.id == OrganizationMember.user_id)
            .where(
                Household.id == alert.household_id,
                Organization.is_active.is_(True),
                OrganizationMember.role.in_(("org_admin", "care_staff")),
                User.is_active.is_(True),
                PushSubscription.is_active.is_(True),
                _active_web_sub_filter(),
            )
        ).all()
        by_id = {sub.id: sub for sub in family_subs}
        for sub in org_subs:
            by_id.setdefault(sub.id, sub)
        subscriptions = list(by_id.values())
    if not subscriptions:
        return

    title, body = build_incident_copy(alert)
    payload = json.dumps({"title": title, "body": body, "url": "/binh-an"}, ensure_ascii=False)
    _deliver_browser_push(session_factory, subscriptions, payload)


def _send_household_info_sync(session_factory, household_id: int, title: str, body: str, url: str) -> None:
    if not (settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY):
        return
    with session_factory() as db:
        subscriptions = _list_family_subscriptions(db, household_id)
    if not subscriptions:
        return
    payload = json.dumps({"title": title, "body": body, "url": url}, ensure_ascii=False)
    _deliver_browser_push(session_factory, subscriptions, payload)


async def send_household_info_web_push(
    session_factory,
    household_id: int,
    title: str,
    body: str,
    url: str = "/lich-nhac",
) -> None:
    await asyncio.to_thread(_send_household_info_sync, session_factory, household_id, title, body, url)


async def notify_incident_channels(db_or_factory, alert: IncidentAlert) -> None:
    if alert.status != "open":
        return
    browser_sessions = sessionmaker(bind=db_or_factory.get_bind()) if isinstance(db_or_factory, Session) else db_or_factory
    try:
        await asyncio.gather(
            mobile_push_service.notify_open_incident(db_or_factory, alert),
            asyncio.to_thread(_notify_browsers, browser_sessions, alert),
        )
    except SQLAlchemyError:
        logger.exception("Unable to dispatch push for incident %s", alert.incident_id)
