from app.core.security_v2 import encrypt_device_secret
from app.models.v2 import LumoHub


def provision_hub(db, *, serial_code, secret, claim_pin_hash):
    hub = LumoHub(
        serial_code=serial_code,
        claim_pin_hash=claim_pin_hash,
        device_secret_enc=encrypt_device_secret(secret, serial_code),
    )
    db.add(hub)
    db.flush()
    return hub
