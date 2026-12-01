from typing import Literal
from pydantic import Field, model_validator
from . import Contract

OFFLINE_THRESHOLD_SECONDS = 300


class HubClaim(Contract):
    household_id: int = Field(gt=0)
    serial_code: str = Field(min_length=1, max_length=32)
    claim_pin: str = Field(pattern=r"^[A-Z0-9]{8}$")


class SpeakNow(Contract):
    mode: Literal["tts", "voice_slot"]
    text: str | None = Field(None, min_length=1, max_length=300)
    voice_message_id: int | None = Field(None, gt=0)
    override_quiet_hours: bool = False

    @model_validator(mode="after")
    def validate_source(self):
        if self.mode == "tts" and (self.text is None or self.voice_message_id is not None):
            raise ValueError("TTS requires text")
        if self.mode == "voice_slot" and (self.voice_message_id is None or self.text is not None):
            raise ValueError("Voice playback requires a message ID")
        return self


class BandPair(Contract):
    slot_index: Literal[1, 2]
    ble_mac: str = Field(pattern=r"^(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$")
    wear_mode: Literal["wrist_band", "chest_pendant"] = "wrist_band"
    elder_profile_id: int | None = Field(None, gt=0)


class HubSettingsPatch(Contract):
    speaker_volume: int | None = Field(None, ge=0, le=100)
    led_brightness: int | None = Field(None, ge=0, le=100)
    grace_period_sec: int | None = Field(None, ge=10, le=30)


class BandPatch(Contract):
    elder_profile_id: int | None = Field(None, gt=0)
    wear_mode: str | None = Field(None, pattern=r"^(wrist_band|chest_pendant)$")
