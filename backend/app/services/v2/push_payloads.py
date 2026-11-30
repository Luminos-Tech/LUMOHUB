"""Payload builders and permanent provider-error matchers for FCM, APNs, and Expo push."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.v2 import ElderProfile, Household, Organization, SafetyIncident

FCM_PERMANENT_CODES = {"UNREGISTERED", "SENDER_ID_MISMATCH"}
APNS_PERMANENT_REASONS = {"BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic"}

INCIDENT_TITLES = {
    "critical_fall": "Cần kiểm tra ngay: Nghi ngờ té ngã",
    "sos_button": "Cần kiểm tra ngay: Tín hiệu SOS từ Hub",
    "soft_fall": "Cần chú ý: Phát hiện va chạm tại nhà",
    "abnormal_silence": "Cần kiểm tra: Chưa thấy sinh hoạt mới",
    "hub_power_lost": "Cảnh báo nguồn điện LUMO Hub",
    "hub_offline": "LUMO Hub tạm mất kết nối",
    "band_battery_low": "Pin vòng đeo LUMO Band sắp cạn",
}


@dataclass(frozen=True)
class IncidentAlert:
    incident_id: int
    household_id: int
    incident_type: str
    severity: str
    status: str
    occurred_at_iso: str
    household_name: str = "Gia đình"
    elder_name: str | None = None
    critical_alerts_enabled: bool = False
    critical_alert_volume: float = 1.0
    critical_alert_sound: str = "default"

    @classmethod
    def from_incident(cls, db: Session, inc: SafetyIncident) -> "IncidentAlert":
        household = db.get(Household, inc.household_id)
        org = (
            db.get(Organization, household.organization_id)
            if household is not None and household.organization_id is not None
            else None
        )
        elder = db.get(ElderProfile, inc.elder_profile_id) if inc.elder_profile_id else None
        critical_enabled = (
            bool(settings.APNS_CRITICAL_ALERTS_ENABLED)
            or bool(household and household.ios_critical_alerts_enabled)
            or bool(org and org.is_active and org.ios_critical_alerts_enabled)
        )
        volume = max(0.0, min(1.0, float(settings.APNS_CRITICAL_ALERTS_VOLUME)))
        sound_name = (settings.APNS_CRITICAL_ALERTS_SOUND or "default").strip() or "default"
        return cls(
            incident_id=inc.id,
            household_id=inc.household_id,
            incident_type=inc.incident_type,
            severity=inc.severity,
            status=inc.status,
            occurred_at_iso=inc.occurred_at.isoformat(),
            household_name=household.name if household else "Gia đình",
            elder_name=elder.display_name if elder else None,
            critical_alerts_enabled=critical_enabled,
            critical_alert_volume=volume,
            critical_alert_sound=sound_name,
        )


def build_incident_copy(alert: IncidentAlert) -> tuple[str, str]:
    title = INCIDENT_TITLES.get(alert.incident_type, "Thông báo an toàn từ LUMO Hub")
    bodies = {
        "critical_fall": "Có tín hiệu nghi ngờ té ngã tại gia đình. Vui lòng mở ứng dụng LUMO để kiểm tra ngay.",
        "sos_button": "Có tín hiệu SOS khẩn cấp từ LUMO Hub. Vui lòng mở ứng dụng LUMO để kiểm tra ngay.",
        "soft_fall": "Có tín hiệu va chạm tại gia đình. Vui lòng mở ứng dụng LUMO để kiểm tra.",
        "abnormal_silence": "Chưa ghi nhận tương tác mới vượt ngưỡng cài đặt. Vui lòng gọi hỏi thăm người thân.",
        "hub_power_lost": "LUMO Hub vừa chuyển sang dùng pin dự phòng.",
        "hub_offline": "LUMO Hub tạm mất kết nối quá 5 phút.",
        "band_battery_low": "Pin vòng đeo LUMO Band sắp cạn. Vui lòng kiểm tra trên ứng dụng LUMO.",
    }
    return title, bodies.get(alert.incident_type, "Có sự kiện an toàn mới từ LUMO Hub. Vui lòng mở ứng dụng để kiểm tra.")


def _alert_data(alert: IncidentAlert) -> dict[str, str]:
    return {
        "incident_id": str(alert.incident_id),
        "household_id": str(alert.household_id),
        "incident_type": alert.incident_type,
        "severity": alert.severity,
        "status": alert.status,
        "occurred_at": alert.occurred_at_iso,
    }


def build_fcm_payload(push_token: str, alert: IncidentAlert) -> dict[str, Any]:
    title, body = build_incident_copy(alert)
    return {
        "message": {
            "token": push_token,
            "notification": {"title": title, "body": body},
            "data": _alert_data(alert),
            "android": {
                "priority": "HIGH",
                "ttl": "60s",
                "notification": {
                    "channel_id": "lumo_critical",
                    "notification_priority": "PRIORITY_MAX",
                    "default_sound": True,
                    "visibility": "PRIVATE",
                },
            },
        }
    }


def build_apns_headers(bundle_id: str, auth_token: str) -> dict[str, str]:
    return {
        "authorization": f"bearer {auth_token}",
        "apns-topic": bundle_id,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json",
    }


def build_apns_payload(alert: IncidentAlert) -> dict[str, Any]:
    title, body = build_incident_copy(alert)
    use_critical = bool(alert.critical_alerts_enabled and alert.severity == "critical")
    interruption_level = "critical" if use_critical else "time-sensitive"
    sound: Any = (
        {
            "critical": 1,
            "name": alert.critical_alert_sound or "default",
            "volume": max(0.0, min(1.0, float(alert.critical_alert_volume))),
        }
        if use_critical
        else "default"
    )
    return {
        "aps": {
            "alert": {"title": title, "body": body},
            "sound": sound,
            "interruption-level": interruption_level,
            "relevance-score": 1.0,
        },
        **_alert_data(alert),
    }


def build_expo_payload(push_token: str, platform: str, alert: IncidentAlert) -> dict[str, Any]:
    title, body = build_incident_copy(alert)
    use_critical = bool(alert.critical_alerts_enabled and alert.severity == "critical")
    msg: dict[str, Any] = {
        "to": push_token,
        "title": title,
        "body": body,
        "sound": "default",
        "priority": "high",
        "data": _alert_data(alert),
    }
    if platform == "android":
        msg["channelId"] = "lumo_critical"
    elif platform == "ios":
        msg["interruptionLevel"] = "critical" if use_critical else "time-sensitive"
        if use_critical:
            msg["sound"] = {
                "critical": True,
                "name": alert.critical_alert_sound or "default",
                "volume": max(0.0, min(1.0, float(alert.critical_alert_volume))),
            }
    return msg


def is_fcm_permanent_error(status_code: int, body: Any) -> tuple[bool, str]:
    codes: list[str] = []
    msg = ""
    if isinstance(body, dict):
        err = body.get("error") if isinstance(body.get("error"), dict) else body
        for key in ("status", "errorCode", "code"):
            val = err.get(key)
            if isinstance(val, str):
                codes.append(val.upper())
        for item in err.get("details") or []:
            if isinstance(item, dict) and isinstance(item.get("errorCode"), str):
                codes.append(item["errorCode"].upper())
        msg = str(err.get("message") or "")
    if any(c in FCM_PERMANENT_CODES for c in codes):
        return True, next(c for c in codes if c in FCM_PERMANENT_CODES)
    if "INVALID_ARGUMENT" in codes and "registration token" in msg.lower():
        return True, "INVALID_ARGUMENT"
    if status_code == 404 and ("NOT_FOUND" in codes or "requested entity was not found" in msg.lower()):
        return True, "UNREGISTERED"
    return False, codes[0] if codes else f"HTTP_{status_code}"


def is_apns_permanent_error(status_code: int, body: Any) -> tuple[bool, str]:
    reason = str(body.get("reason")) if isinstance(body, dict) and body.get("reason") else ""
    if status_code == 410 or (status_code == 400 and reason in APNS_PERMANENT_REASONS):
        return True, reason or "Unregistered"
    return False, reason or f"HTTP_{status_code}"


def is_expo_permanent_error(status_code: int, body: Any) -> tuple[bool, str]:
    if isinstance(body, dict):
        data = body.get("data")
        item = data[0] if isinstance(data, list) and data else data
        if isinstance(item, dict) and item.get("status") == "error":
            details = item.get("details") if isinstance(item.get("details"), dict) else {}
            err = str(details.get("error") or item.get("message") or "EXPO_ERROR")
            return details.get("error") == "DeviceNotRegistered", err
    return False, f"HTTP_{status_code}"
