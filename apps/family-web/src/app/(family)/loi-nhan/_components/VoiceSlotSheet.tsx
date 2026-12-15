"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, RotateCcw, Trash2, Upload, Volume2 } from "lucide-react";
import type { AudioCodec, VoiceRead, VoiceSlotMeta } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { formatDurationSec } from "@/lib/format";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { VoiceRecorderPanel } from "@/app/(family)/loi-nhan/_components/VoiceRecorderPanel";
import { SavedVoicePlayer } from "./SavedVoicePlayer";
import { useVoiceRecorder } from "@/app/(family)/loi-nhan/_components/useVoiceRecorder";

interface VoiceSlotSheetProps {
  open: boolean;
  slot: VoiceSlotMeta | null;
  voice: VoiceRead | undefined;
  householdId: number;
  hubId: number | null;
  codec: AudioCodec;
  isOffline: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function VoiceSlotSheet({
  open,
  slot,
  voice,
  householdId,
  hubId,
  codec,
  isOffline,
  onClose,
  onChanged,
}: VoiceSlotSheetProps) {
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const targetRate = codec === "pcm_16k" ? 16000 : 24000;

  const [draft, setDraft] = useState<{ blob: Blob; previewUrl: string } | null>(null);
  const [selectedScriptIdx, setSelectedScriptIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [playedOnHub, setPlayedOnHub] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draftUrlRef = useRef<string | null>(null);
  const playTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDraft = () => {
    if (draftUrlRef.current) {
      URL.revokeObjectURL(draftUrlRef.current);
      draftUrlRef.current = null;
    }
    setDraft(null);
  };

  useEffect(() => () => {
    if (draftUrlRef.current) URL.revokeObjectURL(draftUrlRef.current);
    if (playTimerRef.current) clearTimeout(playTimerRef.current);
  }, []);

  useEffect(() => {
    setSelectedScriptIdx(0);
    setPlayedOnHub(false);
  }, [slot?.slot_key]);

  const stageDraftBlob = async (rawBlob: Blob): Promise<void> => {
    clearDraft();
    const previewUrl = URL.createObjectURL(rawBlob);
    draftUrlRef.current = previewUrl;
    setDraft({ blob: rawBlob, previewUrl });
    setErrorMsg(null);
  };

  const recorder = useVoiceRecorder({
    maxSeconds,
    onRecorded: stageDraftBlob,
    onError: (msg) => setErrorMsg(msg),
  });

  if (!slot) return null;

  const scripts = slot.samplePhrases.length > 0 ? slot.samplePhrases : [slot.samplePhrase];

  const handleSaveDraft = async () => {
    if (!draft) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const wavBlob = await convertBlobToPcmWav(draft.blob, targetRate);
      await apiClient.uploadVoice(householdId, slot.slot_key, slot.label, wavBlob, codec);
      clearDraft();
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa thể lưu bản thu.");
    } finally {
      setBusy(false);
    }
  };

  const handlePlayOnHub = async (overrideQuietHours: boolean) => {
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
      setPlayedOnHub(true);
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
      playTimerRef.current = setTimeout(() => setPlayedOnHub(false), 2000);
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm(true);
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : "Không thể phát thử lên Hub.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!voice) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.deleteVoice(voice.id);
      setDeleteConfirm(false);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa xóa được lời nhắn.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSheet
      open={open}
      title={`${slot.order}. ${slot.label}`}
      onClose={() => {
        recorder.cancel();
        clearDraft();
        setQuietConfirm(false);
        setDeleteConfirm(false);
        setErrorMsg(null);
        setPlayedOnHub(false);
        onClose();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink-secondary">Đồng bộ Hub</span>
        <StatusBadge
          tone={!voice ? "offline" : voice.synced_to_hub_at ? "safe" : "warn"}
          label={!voice ? "Chưa thu" : voice.synced_to_hub_at ? "Đã đồng bộ" : "Chờ đồng bộ"}
        />
      </div>

      <VoiceRecorderPanel
        recording={recorder.recording}
        elapsedMs={recorder.elapsedMs}
        maxSeconds={maxSeconds}
        disabled={busy || isOffline}
        scripts={scripts}
        selectedScriptIdx={selectedScriptIdx}
        onSelectScript={setSelectedScriptIdx}
        onToggle={() => {
          if (recorder.recording) {
            recorder.stop();
          } else {
            setErrorMsg(null);
            void recorder.start();
          }
        }}
      />

      {draft ? (
        <div className="rounded-2xl border border-accent/40 bg-accent-soft/35 p-3.5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-accent-ink">Bản nháp</p>
          <audio controls src={draft.previewUrl} className="w-full" />
          <div className="grid grid-cols-2 gap-2">
            <TouchButton loading={busy} onClick={() => void handleSaveDraft()}>
              <Check aria-hidden="true" className="h-4 w-4" />
              <span>Lưu</span>
            </TouchButton>
            <TouchButton variant="secondary" disabled={busy} onClick={clearDraft}>
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              <span>Bỏ</span>
            </TouchButton>
          </div>
        </div>
      ) : voice ? (
        <div className="rounded-2xl bg-bg-muted/55 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary tabular-nums">
            <span>Bản hiện tại · {formatDurationSec(voice.duration_ms)}</span>
            <span>Sẵn sàng</span>
          </div>
          {open ? <SavedVoicePlayer key={voice.id} voiceId={voice.id} /> : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          aria-label={`Chọn tệp âm thanh cho ${slot.label}`}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void stageDraftBlob(file);
          }}
        />
        <TouchButton variant="secondary" disabled={busy || recorder.recording || isOffline} onClick={() => fileInputRef.current?.click()}>
          <Upload aria-hidden="true" className="h-4 w-4" />
          <span>Chọn tệp</span>
        </TouchButton>

        {voice ? (
          <TouchButton variant="primary" disabled={busy || !hubId || isOffline} onClick={() => void handlePlayOnHub(false)}>
            {playedOnHub ? (
              <Check aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Volume2 aria-hidden="true" className="h-4 w-4" />
            )}
            <span>{playedOnHub ? "Đã phát" : "Phát Hub"}</span>
          </TouchButton>
        ) : null}
      </div>

      {quietConfirm ? (
        <div className="rounded-2xl bg-warn-soft p-3.5 space-y-2.5">
          <p className="text-sm font-semibold text-ink">Đang trong Giờ yên tĩnh. Vẫn phát?</p>
          <div className="flex flex-wrap gap-2">
            <TouchButton size="sm" loading={busy} onClick={() => void handlePlayOnHub(true)}>Phát</TouchButton>
            <TouchButton size="sm" variant="secondary" onClick={() => setQuietConfirm(false)}>Để sau</TouchButton>
          </div>
        </div>
      ) : null}

      {voice ? (
        <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
          {deleteConfirm ? (
            <div className="w-full rounded-xl bg-danger-soft px-3.5 py-2 flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-semibold text-danger-ink">Xóa bản thu?</span>
              <div className="flex gap-2">
                <TouchButton size="sm" variant="ghost" onClick={() => setDeleteConfirm(false)}>Hủy</TouchButton>
                <TouchButton size="sm" variant="danger" loading={busy} onClick={() => void handleDelete()}>Xóa</TouchButton>
              </div>
            </div>
          ) : (
            <TouchButton fullWidth size="sm" variant="ghost" disabled={busy || isOffline} onClick={() => setDeleteConfirm(true)}>
              <Trash2 aria-hidden="true" className="h-4 w-4 text-danger-ink" />
              <span className="text-danger-ink">Xóa bản thu</span>
            </TouchButton>
          )}
        </div>
      ) : null}

      {errorMsg ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-danger-ink">
          {errorMsg}
        </p>
      ) : null}
    </SettingsSheet>
  );
}
