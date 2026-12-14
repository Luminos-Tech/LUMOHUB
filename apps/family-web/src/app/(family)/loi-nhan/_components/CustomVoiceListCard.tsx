"use client";

import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowUpRight, Pause, Play, Trash2 } from "lucide-react";
import { VOICE_SLOTS_ORDERED, type AudioCodec, type VoiceSlot } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { type CustomVoiceMemo, deleteCustomVoiceMemo } from "@/lib/custom-voice-store";
import { formatDurationSec } from "@/lib/format";

interface CustomVoiceListCardProps {
  memos: CustomVoiceMemo[];
  householdId: number;
  codec: AudioCodec;
  isOffline: boolean;
  onLocalChanged: () => Promise<void>;
  onHubSynced: () => Promise<void>;
}

export function CustomVoiceListCard({
  memos,
  householdId,
  codec,
  isOffline,
  onLocalChanged,
  onHubSynced,
}: CustomVoiceListCardProps) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [assignId, setAssignId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setPlayingId(null);
  };

  useEffect(() => () => stopAudio(), []);

  if (memos.length === 0) return null;

  const targetRate = codec === "pcm_16k" ? 16000 : 24000;

  const handleTogglePlay = (memo: CustomVoiceMemo) => {
    if (playingId === memo.id) {
      stopAudio();
      return;
    }
    stopAudio();
    const url = URL.createObjectURL(memo.blob);
    objectUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => stopAudio();
    setPlayingId(memo.id);
    void audio.play().catch(() => stopAudio());
  };

  const handleAssignToSlot = async (memo: CustomVoiceMemo, slotKey: VoiceSlot, slotLabel: string) => {
    setBusyId(memo.id);
    setFeedback(null);
    try {
      const wavBlob = await convertBlobToPcmWav(memo.blob, targetRate);
      await apiClient.uploadVoice(householdId, slotKey, memo.title || slotLabel, wavBlob, codec);
      setAssignId(null);
      await onHubSynced();
      setFeedback({ type: "ok", msg: `Đã gắn vào ${slotLabel}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa gắn được lên Hub." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (playingId === id) stopAudio();
    setBusyId(id);
    try {
      await deleteCustomVoiceMemo(id);
      await onLocalChanged();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lumo-group overflow-hidden">
      <div className="px-4 sm:px-5 py-3 border-b border-border flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Bản thu thêm</h2>
        <span className="text-xs text-ink-muted">Lưu trên máy</span>
      </div>

      <div className="divide-y divide-border">
        {memos.map((memo) => {
          const isPlaying = playingId === memo.id;
          const isAssigning = assignId === memo.id;
          return (
            <div key={memo.id} className="px-4 sm:px-5 py-3 space-y-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={isPlaying ? `Tạm dừng ${memo.title}` : `Nghe ${memo.title}`}
                  onClick={() => handleTogglePlay(memo)}
                  className={clsx(
                    "lumo-pressable h-10 w-10 rounded-full flex items-center justify-center shrink-0",
                    isPlaying ? "bg-accent text-on-accent" : "bg-bg-muted text-ink"
                  )}
                >
                  {isPlaying ? (
                    <Pause aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Play aria-hidden="true" className="h-4 w-4 ml-0.5" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{memo.title}</p>
                  <p className="text-xs text-ink-muted tabular-nums">{formatDurationSec(memo.durationMs)}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={isOffline || busyId === memo.id}
                    onClick={() => setAssignId(isAssigning ? null : memo.id)}
                    className="lumo-pressable min-h-[34px] inline-flex items-center gap-1 rounded-full bg-bg-muted px-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-soft disabled:opacity-45"
                  >
                    <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Gắn Hub</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === memo.id}
                    aria-label={`Xóa ${memo.title}`}
                    onClick={() => void handleDelete(memo.id)}
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full text-danger-ink hover:bg-danger-soft disabled:opacity-45"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {isAssigning ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {VOICE_SLOTS_ORDERED.map((slot) => (
                    <button
                      key={slot.slot_key}
                      type="button"
                      disabled={busyId === memo.id || isOffline}
                      onClick={() => void handleAssignToSlot(memo, slot.slot_key, slot.label)}
                      className="lumo-pressable min-h-[32px] rounded-full bg-accent-soft px-3 text-xs font-semibold text-accent-ink hover:bg-bg-muted disabled:opacity-45"
                    >
                      {slot.order}. {slot.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {feedback ? (
        <p role="status" className={clsx("px-4 sm:px-5 pb-3 text-xs font-semibold", feedback.type === "ok" ? "text-safe-ink" : "text-danger-ink")}>
          {feedback.msg}
        </p>
      ) : null}
    </section>
  );
}
