from sqlalchemy import select
from app.core.security_v2 import decrypt_device_secret, encrypt_device_secret
from app.models.v2 import LumoHub
from .household import require_member

def provision_hub(db, *, serial_code, secret, claim_pin_hash):
    hub = LumoHub(serial_code=serial_code, claim_pin_hash=claim_pin_hash,
                  device_secret_enc=encrypt_device_secret(secret, serial_code))
    db.add(hub)
    db.flush()
    return hub

def get_hub_for_member(db, household_id, user_id, hub_id, *, owner=False):
    require_member(db, household_id, user_id, owner=owner)
    return db.scalar(select(LumoHub).where(
        LumoHub.id == hub_id, LumoHub.household_id == household_id,
    ))

def get_device_secret(db, serial_code):
    hub = db.scalar(select(LumoHub).where(LumoHub.serial_code == serial_code))
    if hub is None:
        raise LookupError("HUB_NOT_FOUND")
    return decrypt_device_secret(hub.device_secret_enc, hub.serial_code)
