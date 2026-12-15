from datetime import date, datetime
from typing import Annotated, Literal
from pydantic import Field, StringConstraints, model_validator
from . import Contract

VoiceSlot = Annotated[
    str,
    StringConstraints(pattern=r"^(greeting|health|checkin|medicine|custom_[a-z0-9]{4,12})$"),
]
AudioCodec = Literal["pcm_16k", "pcm_24k"]

class VoiceUpload(Contract):
    slot_key: VoiceSlot
    title: str = Field(min_length=1, max_length=100)

class VoiceRead(VoiceUpload):
    id: int
    audio_codec: AudioCodec
    duration_ms: int = Field(ge=500, le=30000)
    synced_to_hub_at: datetime | None

    @model_validator(mode="after")
    def validate_duration(self):
        if self.audio_codec == "pcm_16k" and self.duration_ms > 15000:
            raise ValueError("PCM 16 kHz supports up to 15 seconds")
        return self

class ScheduleCreate(Contract):
    schedule_type: Literal["morning_greeting", "medicine", "checkin_prompt", "evening_care", "birthday", "custom"]
    title: str = Field(min_length=1, max_length=150)
    time_of_day: str = Field(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    days_mask: int = Field(127, ge=1, le=127)
    scheduled_date: date | None = None
    voice_message_id: int | None = Field(None, gt=0)
    tts_text: str | None = Field(None, max_length=300)
    is_enabled: bool = True

class ScheduleRead(ScheduleCreate):
    id: int
    completed_date: date | None = None
    last_triggered_at: datetime | None
