"use client";

import React, { useState } from "react";
import { HeartPulse, HandHeart, Mic, Pill, SlidersHorizontal, Sun, Volume2 } from "lucide-react";
import type { VoiceRead, VoiceSlot, VoiceSlotMeta } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatDurationSec } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface VoiceSlotCardProps {
  slot: VoiceSlotMeta;
  voice: VoiceRead | undefined;
  hubId: number | null;
  isOffline: boolean;
  onOpenSheet: () => void;
}

const SLOT_ICONS: Record<VoiceSlot, React.ReactNode> = {
  greeting: <Sun aria-hidden="true" className="h-5 w-5" />,
  health: <HeartPulse aria-hidden="true" className="h-5 w-5" />,
  checkin: <HandHeart aria-hidden="true" className="h-5 w-5" />,
  medicine: <Pill aria-hidden="true" className="h-5 w-5" />,
};

export function VoiceSlotCard({
  slot,
  voice,
  hubId,
  isOffline,
  onOpenSheet,
}: VoiceSlotCardProps) {
  const [busy, setBusy] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleQuickPlay = async (overrideQuietHours: boolean) => {
    if (!hubId || !voice) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.speakNow(hubId, {
        mode: "voice_slot",
        text: null,
        voice_message_id: voice.id,
        override_quiet_hours: overrideQuietHours,
      });
      setQuietConfirm(false);
      setFeedback({ type: "ok", msg: "Đã gửi lệnh phát ra loa Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm(true);
      } else {
        setFeedback({
          type: "err",
          msg: err instanceof ApiError ? err.message : "Chưa thể phát ra loa Hub.",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const syncTone = !voice ? "offline" : voice.synced_to_hub_at ? "safe" : "warn";
  const syncLabel = !voice
    ? "Chưa ghi"
    : voice.synced_to_hub_at
      ? `Sẵn sàng · ${formatDurationSec(voice.duration_ms)}`
      : `Đang đồng bộ · ${formatDurationSec(voice.duration_ms)}`;

  return (
    <article className="lumo-card p-4 sm:p-5 flex flex-col justify-between gap-3.5">
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <span className="h-9 w-9 rounded-subcard bg-accent-soft text-accent flex items-center justify-center shrink-0">
            {SLOT_ICONS[slot.slot_key]}
          </span>
          <StatusBadge tone={syncTone} label={syncLabel} />
        </div>

        <div className="space-y-1">
          <h2 className="text-[15px] sm:text-base font-bold text-ink">{slot.defaultTitle}</h2>
          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">{slot.hint}</p>
        </div>
      </div>

      {quietConfirm ? (
        <div className="rounded-subcard border border-warn/40 bg-warn-soft p-3 space-y-2">
          <p className="text-xs font-semibold text-ink">
            Đang trong Giờ yên tĩnh. Vẫn phát ngay?
          </p>
          <div className="flex flex-wrap gap-2">
            <TouchButton size="sm" loading={busy} onClick={() => void handleQuickPlay(true)}>
              Phát ngay
            </TouchButton>
            <TouchButton size="sm" variant="secondary" onClick={() => setQuietConfirm(false)}>
              Để sau
            </TouchButton>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={feedback.type === "ok" ? "text-xs font-semibold text-safe" : "text-xs font-semibold text-danger"}
        >
          {feedback.msg}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {voice ? (
          <>
            <TouchButton
              variant="primary"
              disabled={busy || !hubId || isOffline}
              loading={busy}
              onClick={() => void handleQuickPlay(false)}
            >
              <Volume2 aria-hidden="true" className="h-4 w-4" />
              <span>Phát ra Loa</span>
            </TouchButton>
            <TouchButton variant="secondary" onClick={onOpenSheet}>
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              <span>Nghe & Sửa</span>
            </TouchButton>
          </>
        ) : (
          <TouchButton
            variant="secondary"
            fullWidth
            disabled={isOffline}
            onClick={onOpenSheet}
          >
            <Mic aria-hidden="true" className="h-4 w-4 text-accent" />
            <span>Ghi âm / Tải tệp</span>
          </TouchButton>
        )}
      </div>
    </article>
  );
}
