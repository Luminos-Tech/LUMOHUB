"""Mobile push dispatch orchestration for open safety incidents."""
from __future__ import annotations

import asyncio
import logging
from contextlib import AsyncExitStack, contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

import httpx
from sqlalchemy.orm import Session, sessionmaker

logger = logging.getLogger(__name__)

from app.core.config import settings
from app.crud.v2.push import deactivate_mobile_push_tokens, list_active_household_push_tokens
from app.models.v2 import MobilePushToken
from app.services.v2.push_payloads import (
    IncidentAlert,
    build_apns_headers,
    build_apns_payload,
    build_expo_payload,
    build_fcm_payload,
    is_apns_permanent_error,
    is_expo_permanent_error,
    is_fcm_permanent_error,
)

PushTransport = Callable[[str, dict[str, str], dict[str, Any]], Awaitable[tuple[int, Any]]]


@dataclass(frozen=True)
class PushTarget:
    token_id: int
    platform: str
    push_token: str
    token_provider: str


@dataclass(frozen=True)
class PushDeliveryResult:
    token_id: int
    provider: str
    ok: bool
    permanent_failure: bool = False
    reason: str | None = None


@dataclass(frozen=True)
class PushDispatchReport:
    attempted: int = 0
    delivered: int = 0
    failed: int = 0
    deactivated_token_ids: tuple[int, ...] = field(default_factory=tuple)
    skipped: bool = False


async def _post_with_client(
    client: httpx.AsyncClient, url: str, headers: dict[str, str], payload: dict[str, Any]
) -> tuple[int, Any]:
    res = await client.post(url, headers=headers, json=payload)
    try:
        data = res.json()
    except ValueError:
        data = res.text
    return res.status_code, data


async def _default_transport(url: str, headers: dict[str, str], payload: dict[str, Any]) -> tuple[int, Any]:
    async with httpx.AsyncClient(timeout=5.0) as client:
        return await _post_with_client(client, url, headers, payload)


def _create_apns_client() -> httpx.AsyncClient:
    try:
        return httpx.AsyncClient(timeout=5.0, http2=True)
    except ImportError:
        return httpx.AsyncClient(timeout=5.0)


@contextmanager
def _session_scope(db_or_factory):
    if isinstance(db_or_factory, Session):
        yield db_or_factory
    else:
        with db_or_factory() as session:
            yield session


def _thread_safe_factory(db_or_factory):
    if isinstance(db_or_factory, Session):
        return sessionmaker(autocommit=False, autoflush=False, bind=db_or_factory.get_bind())
    return db_or_factory


def _load_targets_sync(db_or_factory, household_id: int) -> list[PushTarget]:
    with _session_scope(db_or_factory) as db:
        rows: list[MobilePushToken] = list_active_household_push_tokens(db, household_id)
        return [PushTarget(r.id, r.platform, r.push_token, r.token_provider) for r in rows]


def _deactivate_tokens_sync(db_or_factory, invalid_ids: list[int]) -> None:
    with _session_scope(db_or_factory) as db:
        deactivate_mobile_push_tokens(db, invalid_ids, datetime.now(timezone.utc))
        db.commit()


class MobilePushService:
    def __init__(self, transport: PushTransport | None = None):
        self._transport = transport

    async def _send_target(
        self,
        target: PushTarget,
        alert: IncidentAlert,
        transport: PushTransport | None,
        http_client: httpx.AsyncClient | None = None,
    ) -> PushDeliveryResult | None:
        custom = transport is not None
        if transport is not None:
            send_fn = transport
        elif http_client is not None:
            async def send_fn(url: str, headers: dict[str, str], payload: dict[str, Any]) -> tuple[int, Any]:
                return await _post_with_client(http_client, url, headers, payload)
        else:
            send_fn = _default_transport

        if target.token_provider == "fcm":
            if not custom and (not (settings.FCM_API_URL or settings.FCM_PROJECT_ID) or not settings.FCM_ACCESS_TOKEN):
                return None
            url = settings.FCM_API_URL or f"https://fcm.googleapis.com/v1/projects/{settings.FCM_PROJECT_ID or 'lumohub-local'}/messages:send"
            headers = {"authorization": f"Bearer {settings.FCM_ACCESS_TOKEN or 'mock-fcm-token'}", "content-type": "application/json"}
            status_code, body = await send_fn(url, headers, build_fcm_payload(target.push_token, alert))
            if 200 <= status_code < 300:
                return PushDeliveryResult(target.token_id, "fcm", True)
            perm, reason = is_fcm_permanent_error(status_code, body)
            return PushDeliveryResult(target.token_id, "fcm", False, perm, reason)

        if target.token_provider == "apns":
            if not custom and not (settings.APNS_AUTH_TOKEN and settings.APNS_BUNDLE_ID):
                return None
            host = "https://api.sandbox.push.apple.com" if settings.APNS_USE_SANDBOX else "https://api.push.apple.com"
            url = f"{host}/3/device/{target.push_token}"
            headers = build_apns_headers(settings.APNS_BUNDLE_ID or "vn.pro.luminostech.family", settings.APNS_AUTH_TOKEN or "mock-apns-token")
            status_code, body = await send_fn(url, headers, build_apns_payload(alert))
            if 200 <= status_code < 300:
                return PushDeliveryResult(target.token_id, "apns", True)
            perm, reason = is_apns_permanent_error(status_code, body)
            return PushDeliveryResult(target.token_id, "apns", False, perm, reason)

        if not custom and not settings.EXPO_PUSH_URL:
            return None
        headers = {"content-type": "application/json"}
        if settings.EXPO_ACCESS_TOKEN:
            headers["authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"
        status_code, body = await send_fn(
            settings.EXPO_PUSH_URL or "https://exp.host/--/api/v2/push/send",
            headers,
            build_expo_payload(target.push_token, target.platform, alert),
        )
        data = body.get("data") if isinstance(body, dict) else None
        item = data[0] if isinstance(data, list) and data else data
        expo_err = isinstance(item, dict) and item.get("status") == "error"
        if 200 <= status_code < 300 and not expo_err:
            return PushDeliveryResult(target.token_id, "expo", True)
        perm, reason = is_expo_permanent_error(status_code, body)
        return PushDeliveryResult(target.token_id, "expo", False, perm, reason)

    async def _dispatch_targets(
        self,
        db_or_factory,
        targets: list[PushTarget],
        transport: PushTransport | None,
        sender_fn,
    ) -> PushDispatchReport:
        if not targets:
            return PushDispatchReport(skipped=True)

        active_transport = transport or self._transport
        sem = asyncio.Semaphore(10)

        async def _dispatch_one(target: PushTarget, http_client: httpx.AsyncClient | None, apns_client: httpx.AsyncClient | None):
            async with sem:
                try:
                    cli = apns_client if (target.token_provider == "apns" and apns_client is not None) else http_client
                    return target.token_id, await sender_fn(target, active_transport, cli)
                except Exception as exc:
                    logger.warning("Mobile push transport error for token %s (%s): %s", target.token_id, target.token_provider, type(exc).__name__)
                    return target.token_id, "EXC"

        async with AsyncExitStack() as stack:
            shared_client = (
                await stack.enter_async_context(httpx.AsyncClient(timeout=5.0))
                if active_transport is None
                else None
            )
            apns_client = (
                await stack.enter_async_context(_create_apns_client())
                if (active_transport is None and any(t.token_provider == "apns" for t in targets))
                else None
            )
            outcomes = await asyncio.gather(*(_dispatch_one(t, shared_client, apns_client) for t in targets))

        attempted = delivered = failed = 0
        invalid_ids: list[int] = []
        for token_id, res in outcomes:
            if res == "EXC":
                attempted += 1
                failed += 1
                continue
            if res is None:
                continue
            attempted += 1
            if res.ok:
                delivered += 1
            else:
                failed += 1
                if res.permanent_failure:
                    invalid_ids.append(token_id)

        if invalid_ids:
            is_sqlite = isinstance(db_or_factory, Session) and db_or_factory.get_bind().dialect.name == "sqlite"
            if is_sqlite:
                _deactivate_tokens_sync(db_or_factory, invalid_ids)
            else:
                await asyncio.to_thread(_deactivate_tokens_sync, _thread_safe_factory(db_or_factory), invalid_ids)

        return PushDispatchReport(
            attempted=attempted,
            delivered=delivered,
            failed=failed,
            deactivated_token_ids=tuple(invalid_ids),
            skipped=(attempted == 0),
        )

    async def notify_open_incident(
        self,
        db_or_factory,
        alert: IncidentAlert,
        *,
        transport: PushTransport | None = None,
    ) -> PushDispatchReport:
        if alert.status != "open":
            return PushDispatchReport(skipped=True)

        is_sqlite = isinstance(db_or_factory, Session) and db_or_factory.get_bind().dialect.name == "sqlite"
        if is_sqlite:
            targets = _load_targets_sync(db_or_factory, alert.household_id)
        else:
            targets = await asyncio.to_thread(_load_targets_sync, _thread_safe_factory(db_or_factory), alert.household_id)

        return await self._dispatch_targets(
            db_or_factory,
            targets,
            transport,
            lambda target, act, cli: self._send_target(target, alert, act, cli),
        )

    async def _send_info_target(
        self,
        target: PushTarget,
        title: str,
        body: str,
        data: dict[str, str],
        transport: PushTransport | None,
        http_client: httpx.AsyncClient | None = None,
    ) -> PushDeliveryResult | None:
        custom = transport is not None
        if transport is not None:
            send_fn = transport
        elif http_client is not None:
            async def send_fn(url: str, headers: dict[str, str], payload: dict[str, Any]) -> tuple[int, Any]:
                return await _post_with_client(http_client, url, headers, payload)
        else:
            send_fn = _default_transport

        if target.token_provider == "fcm":
            if not custom and (not (settings.FCM_API_URL or settings.FCM_PROJECT_ID) or not settings.FCM_ACCESS_TOKEN):
                return None
            url = settings.FCM_API_URL or f"https://fcm.googleapis.com/v1/projects/{settings.FCM_PROJECT_ID or 'lumohub-local'}/messages:send"
            headers = {"authorization": f"Bearer {settings.FCM_ACCESS_TOKEN or 'mock-fcm-token'}", "content-type": "application/json"}
            fcm_payload = {"message": {"token": target.push_token, "notification": {"title": title, "body": body}, "data": data}}
            status_code, resp_body = await send_fn(url, headers, fcm_payload)
            if 200 <= status_code < 300:
                return PushDeliveryResult(target.token_id, "fcm", True)
            perm, reason = is_fcm_permanent_error(status_code, resp_body)
            return PushDeliveryResult(target.token_id, "fcm", False, perm, reason)

        if target.token_provider == "apns":
            if not custom and not (settings.APNS_AUTH_TOKEN and settings.APNS_BUNDLE_ID):
                return None
            host = "https://api.sandbox.push.apple.com" if settings.APNS_USE_SANDBOX else "https://api.push.apple.com"
            url = f"{host}/3/device/{target.push_token}"
            headers = build_apns_headers(settings.APNS_BUNDLE_ID or "vn.pro.luminostech.family", settings.APNS_AUTH_TOKEN or "mock-apns-token")
            headers["apns-priority"] = "5"
            apns_payload = {"aps": {"alert": {"title": title, "body": body}, "sound": "default"}, **data}
            status_code, resp_body = await send_fn(url, headers, apns_payload)
            if 200 <= status_code < 300:
                return PushDeliveryResult(target.token_id, "apns", True)
            perm, reason = is_apns_permanent_error(status_code, resp_body)
            return PushDeliveryResult(target.token_id, "apns", False, perm, reason)

        if not custom and not settings.EXPO_PUSH_URL:
            return None
        headers = {"content-type": "application/json"}
        if settings.EXPO_ACCESS_TOKEN:
            headers["authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"
        expo_payload = {"to": target.push_token, "title": title, "body": body, "sound": "default", "data": data}
        status_code, resp_body = await send_fn(settings.EXPO_PUSH_URL or "https://exp.host/--/api/v2/push/send", headers, expo_payload)
        d = resp_body.get("data") if isinstance(resp_body, dict) else None
        item = d[0] if isinstance(d, list) and d else d
        expo_err = isinstance(item, dict) and item.get("status") == "error"
        if 200 <= status_code < 300 and not expo_err:
            return PushDeliveryResult(target.token_id, "expo", True)
        perm, reason = is_expo_permanent_error(status_code, resp_body)
        return PushDeliveryResult(target.token_id, "expo", False, perm, reason)

    async def notify_household_info(
        self,
        db_or_factory,
        household_id: int,
        title: str,
        body: str,
        data: dict[str, str] | None = None,
        *,
        transport: PushTransport | None = None,
    ) -> PushDispatchReport:
        is_sqlite = isinstance(db_or_factory, Session) and db_or_factory.get_bind().dialect.name == "sqlite"
        if is_sqlite:
            targets = _load_targets_sync(db_or_factory, household_id)
        else:
            targets = await asyncio.to_thread(_load_targets_sync, _thread_safe_factory(db_or_factory), household_id)

        extra = data or {}
        return await self._dispatch_targets(
            db_or_factory,
            targets,
            transport,
            lambda target, act, cli: self._send_info_target(target, title, body, extra, act, cli),
        )


mobile_push_service = MobilePushService()
