"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2, Mic, Volume2 } from "lucide-react";
import clsx from "clsx";
import { isCustomVoiceSlot, type VoiceRead, type VoiceSlotMeta } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatDurationSec } from "@/lib/format";
import { TouchButton } from "@/components/ui/TouchButton";

interface VoiceSlotCardProps {
  slot?: VoiceSlotMeta;
  title?: string;
  hint?: string;
  voice: VoiceRead | undefined;
  hubId: number | null;
  isOffline: boolean;
  onOpenSheet: () => void;
}

const WAVE_BARS = [42, 72, 54, 92, 68, 46, 86, 62, 48, 78, 56, 40] as const;

export function VoiceSlotCard({
  slot,
  title,
  hint,
  voice,
  hubId,
  isOffline,
  onOpenSheet,
}: VoiceSlotCardProps) {
  const displayLabel = title || slot?.label || voice?.title || "Lời nhắn";
  const displayHint = hint || slot?.hint || "";
  const isCustom = Boolean(voice && isCustomVoiceSlot(voice.slot_key));
  const statusText = !voice
    ? ""
    : isCustom
      ? "Sẵn sàng phát Hub"
      : voice.synced_to_hub_at
        ? "Đã đồng bộ"
        : "Chờ đồng bộ";
  const isReady = Boolean(voice && (isCustom || voice.synced_to_hub_at));
  const [busy, setBusy] = useState(false);
  const [played, setPlayed] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const playTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (playTimerRef.current) clearTimeout(playTimerRef.current);
  }, []);

  const handleQuickPlay = async (overrideQuietHours: boolean) => {
    if (!hubId || !voice) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.speakNow(hubId, {
        mode: "voice_slot",
        text: null,
        voice_message_id: voice.id,
        override_quiet_hours: overrideQuietHours,
      });
      setQuietConfirm(false);
      setPlayed(true);
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
      playTimerRef.current = setTimeout(() => setPlayed(false), 2000);
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm(true);
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : "Chưa thể phát lên LUMO Hub.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-4 sm:px-5 py-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenSheet}
          className="min-w-0 flex-1 text-left space-y-1 hover:opacity-85 transition-opacity"
        >
          <p className="text-sm sm:text-[15px] font-bold text-ink truncate leading-snug">{displayLabel}</p>
          {voice ? (
            <div className="flex items-center gap-2.5 pt-0.5 min-w-0">
              <div className="flex items-center gap-0.5 h-3.5 w-16 sm:w-20 shrink-0" aria-hidden="true">
                {WAVE_BARS.map((pct, i) => (
                  <span
                    key={i}
                    style={{ height: `${pct}%`, animationDelay: `${(i % 5) * 90}ms` }}
                    className={clsx(
                      "flex-1 rounded-full bg-accent transition-opacity",
                      busy ? "lumo-wave-bar opacity-100" : "opacity-65"
                    )}
                  />
                ))}
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary tabular-nums truncate">
                <span>{formatDurationSec(voice.duration_ms)}</span>
                <span
                  aria-hidden="true"
                  className={clsx(
                    "h-1.5 w-1.5 rounded-full shrink-0",
                    isReady ? "bg-safe-ink" : "bg-warn-ink"
                  )}
                />
                <span className="truncate">{statusText}</span>
              </span>
            </div>
          ) : (
            <p className="text-xs text-ink-secondary truncate">{displayHint}</p>
          )}
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {voice ? (
            <>
              <button
                type="button"
                disabled={busy || !hubId || isOffline}
                onClick={() => void handleQuickPlay(false)}
                aria-label={`Phát ${displayLabel} về Hub`}
                title="Phát về Hub"
                className={clsx(
                  "lumo-pressable h-10 w-10 rounded-full text-on-accent flex items-center justify-center disabled:opacity-45 shrink-0 transition-colors",
                  played ? "bg-safe" : "bg-accent hover:bg-accent-hover"
                )}
              >
                {busy ? (
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : played ? (
                  <Check aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Volume2 aria-hidden="true" className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                disabled={isOffline}
                onClick={onOpenSheet}
                aria-label={`Thu lại hoặc nghe ${displayLabel}`}
                title="Thu lại / Nghe"
                className="lumo-pressable h-10 w-10 rounded-full bg-bg-muted text-ink-secondary hover:text-ink flex items-center justify-center disabled:opacity-45 shrink-0"
              >
                <Mic aria-hidden="true" className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isOffline}
              onClick={onOpenSheet}
              aria-label={`Thu lời nhắn ${displayLabel}`}
              title="Thu lời nhắn"
              className="lumo-pressable h-10 w-10 rounded-full bg-danger text-on-accent flex items-center justify-center hover:opacity-90 disabled:opacity-45 shrink-0"
            >
              <Mic aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {quietConfirm ? (
        <div className="rounded-subcard bg-warn-soft p-3 space-y-2">
          <p className="text-xs font-semibold text-ink">Đang trong Giờ yên tĩnh. Vẫn phát về Hub ngay?</p>
          <div className="flex flex-wrap gap-2">
            <TouchButton size="sm" loading={busy} onClick={() => void handleQuickPlay(true)}>Phát ngay</TouchButton>
            <TouchButton size="sm" variant="secondary" onClick={() => setQuietConfirm(false)}>Để sau</TouchButton>
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <p role="alert" className="text-xs font-semibold text-danger-ink">
          {errorMsg}
        </p>
      ) : null}
    </div>
  );
}

