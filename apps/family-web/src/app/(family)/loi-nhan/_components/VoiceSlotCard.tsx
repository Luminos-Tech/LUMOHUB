"use client";

import React, { useState } from "react";
import { HeartPulse, HandHeart, Mic, Pill, SlidersHorizontal, Sun, Volume2 } from "lucide-react";
import clsx from "clsx";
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

const SLOT_STYLE: Record<VoiceSlot, { icon: React.ReactNode; badgeClass: string }> = {
  greeting: { icon: <Sun aria-hidden="true" className="h-5 w-5" />, badgeClass: "bg-warn-soft text-warn-ink" },
  health: { icon: <HeartPulse aria-hidden="true" className="h-5 w-5" />, badgeClass: "bg-safe-soft text-safe-ink" },
  checkin: { icon: <HandHeart aria-hidden="true" className="h-5 w-5" />, badgeClass: "bg-accent-soft text-accent-ink" },
  medicine: { icon: <Pill aria-hidden="true" className="h-5 w-5" />, badgeClass: "bg-danger-soft text-danger-ink" },
};

const WAVE_BARS = [38, 65, 50, 88, 72, 44, 92, 68, 52, 82, 60, 42, 76, 56, 48, 64] as const;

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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh phát lên LUMO Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm(true);
      } else {
        setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa thể phát lên LUMO Hub." });
      }
    } finally {
      setBusy(false);
    }
  };

  const syncTone = !voice ? "offline" : voice.synced_to_hub_at ? "safe" : "warn";
  const syncLabel = !voice
    ? "Chưa thu"
    : voice.synced_to_hub_at
      ? `Sẵn sàng trên Hub · ${formatDurationSec(voice.duration_ms)}`
      : `Đang đồng bộ · ${formatDurationSec(voice.duration_ms)}`;

  return (
    <article className="relative overflow-hidden lumo-card lumo-card-interactive p-4 sm:p-5 flex flex-col justify-between gap-3.5">
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-3 right-4 text-3xl sm:text-4xl font-bold text-ink/10 tabular-nums leading-none"
      >
        {slot.order}
      </span>

      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2 pr-10">
          <span className={clsx("h-10 w-10 rounded-subcard flex items-center justify-center shrink-0", SLOT_STYLE[slot.slot_key].badgeClass)}>
            {SLOT_STYLE[slot.slot_key].icon}
          </span>
          <StatusBadge tone={syncTone} label={syncLabel} />
        </div>

        <div className="space-y-1">
          <h2 className="text-[15px] sm:text-base font-bold text-ink">{slot.label}</h2>
          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">{slot.hint}</p>
        </div>

        {voice ? (
          <div className="lumo-subcard px-3 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 h-5 flex-1" aria-hidden="true">
              {WAVE_BARS.map((pct, i) => (
                <span
                  key={i}
                  style={{ height: `${pct}%`, animationDelay: `${(i % 5) * 90}ms` }}
                  className={clsx(
                    "w-1 flex-1 rounded-full transition-colors",
                    busy ? "lumo-wave-bar bg-accent-ink" : "bg-accent-ink/60"
                  )}
                />
              ))}
            </div>
            <span className="text-[11px] font-bold text-ink-secondary tabular-nums shrink-0">
              {formatDurationSec(voice.duration_ms)}
            </span>
          </div>
        ) : (
          <p className="lumo-subcard px-3 py-2 text-xs text-ink-secondary italic leading-relaxed">
            Gợi ý đọc thử: &ldquo;{slot.samplePhrase}&rdquo;
          </p>
        )}
      </div>

      {quietConfirm ? (
        <div className="rounded-subcard border border-warn/40 bg-warn-soft p-3 space-y-2">
          <p className="text-xs font-semibold text-ink">Đang trong Giờ yên tĩnh. Vẫn phát lên Hub ngay?</p>
          <div className="flex flex-wrap gap-2">
            <TouchButton size="sm" loading={busy} onClick={() => void handleQuickPlay(true)}>Phát ngay</TouchButton>
            <TouchButton size="sm" variant="secondary" onClick={() => setQuietConfirm(false)}>Để sau</TouchButton>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-xs font-semibold text-safe-ink" : "text-xs font-semibold text-danger-ink"}>
          {feedback.msg}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {voice ? (
          <>
            <TouchButton variant="primary" disabled={busy || !hubId || isOffline} loading={busy} onClick={() => void handleQuickPlay(false)}>
              <Volume2 aria-hidden="true" className="h-4 w-4" />
              <span>Phát lên Hub</span>
            </TouchButton>
            <TouchButton variant="secondary" onClick={onOpenSheet}>
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              <span>Nghe & Sửa</span>
            </TouchButton>
          </>
        ) : (
          <TouchButton variant="secondary" fullWidth disabled={isOffline} onClick={onOpenSheet}>
            <Mic aria-hidden="true" className="h-4 w-4 text-accent-ink" />
            <span>Mở Studio thu âm</span>
          </TouchButton>
        )}
      </div>
    </article>
  );
}
