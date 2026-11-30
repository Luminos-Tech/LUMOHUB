"use client";

import React, { useRef, useState } from "react";
import { Mic, Square, Trash2, Upload, Volume2 } from "lucide-react";
import type { AudioCodec, VoiceRead, VoiceSlotMeta } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { formatDurationSec } from "@/lib/format";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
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

  const [busy, setBusy] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const uploadBlob = async (rawBlob: Blob) => {
    if (!slot) return;
    setBusy(true);
    setFeedback(null);
    try {
      const wavBlob = await convertBlobToPcmWav(rawBlob, targetRate);
      await apiClient.uploadVoice(
        householdId,
        slot.slot_key,
        slot.defaultTitle,
        wavBlob,
        codec
      );
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã lưu bản ghi âm và xếp lịch đồng bộ về Hub." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa thể tải lên bản ghi âm.",
      });
    } finally {
      setBusy(false);
    }
  };

  const recorder = useVoiceRecorder({
    maxSeconds,
    onRecorded: uploadBlob,
    onError: (msg) => setFeedback({ type: "err", msg }),
  });

  if (!slot) return null;

  const handlePlayOnHub = async (overrideQuietHours: boolean) => {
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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh phát lời nhắn ra loa LUMO Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm(true);
      } else {
        setFeedback({
          type: "err",
          msg: err instanceof ApiError ? err.message : "Không thể phát thử xuống Hub.",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!voice) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.deleteVoice(voice.id);
      setDeleteConfirm(false);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã xóa bản ghi âm ở ô này." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa xóa được lời nhắn.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSheet
      open={open}
      title={slot.defaultTitle}
      subtitle={`Ô cố định ${slot.order} · ${slot.hint}`}
      onClose={() => {
        if (recorder.recording) recorder.stop();
        setQuietConfirm(false);
        setDeleteConfirm(false);
        setFeedback(null);
        onClose();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink-secondary">Trạng thái đồng bộ</span>
        <StatusBadge
          tone={!voice ? "offline" : voice.synced_to_hub_at ? "safe" : "warn"}
          label={!voice ? "Chưa ghi" : voice.synced_to_hub_at ? "Đã lưu trên Hub" : "Đang đồng bộ"}
        />
      </div>

      {voice ? (
        <div className="lumo-subcard p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary tabular-nums">
            <span>Thời lượng: {formatDurationSec(voice.duration_ms)}</span>
            <span>{voice.audio_codec === "pcm_16k" ? "16 kHz" : "24 kHz"}</span>
          </div>
          <audio
            controls
            preload="none"
            src={`/api/v2/voice-messages/${voice.id}/stream`}
            className="w-full"
          />
        </div>
      ) : (
        <div className="lumo-subcard p-4 text-sm text-ink-secondary">
          Chưa có bản ghi âm nào. Hãy bấm nút bên dưới để thu giọng trực tiếp hoặc tải tệp âm thanh lên tối đa {maxSeconds} giây.
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        {!recorder.recording ? (
          <TouchButton
            variant="primary"
            disabled={busy || isOffline}
            onClick={() => {
              setFeedback(null);
              void recorder.start();
            }}
          >
            <Mic aria-hidden="true" className="h-4 w-4" />
            <span>{voice ? "Ghi âm lại" : "Bắt đầu ghi âm"}</span>
          </TouchButton>
        ) : (
          <TouchButton variant="danger" onClick={recorder.stop}>
            <Square aria-hidden="true" className="h-4 w-4" />
            <span className="tabular-nums">
              Dừng ghi ({formatDurationSec(recorder.elapsedMs)} / {maxSeconds}s)
            </span>
          </TouchButton>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          aria-label={`Chọn tệp âm thanh cho ${slot.defaultTitle}`}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void uploadBlob(file);
          }}
        />
        <TouchButton
          variant="secondary"
          disabled={busy || recorder.recording || isOffline}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload aria-hidden="true" className="h-4 w-4" />
          <span>Chọn tệp âm thanh</span>
        </TouchButton>

        {voice ? (
          <TouchButton
            variant="secondary"
            disabled={busy || !hubId || isOffline}
            onClick={() => void handlePlayOnHub(false)}
          >
            <Volume2 aria-hidden="true" className="h-4 w-4" />
            <span>Phát ra Loa Hub</span>
          </TouchButton>
        ) : null}
      </div>

      {quietConfirm ? (
        <div className="rounded-subcard border border-warn/40 bg-warn-soft p-3.5 space-y-2.5">
          <p className="text-sm font-semibold text-ink">
            Hiện đang trong Giờ yên tĩnh ban đêm. Bạn có muốn phát bản thu này ngay không?
          </p>
          <div className="flex flex-wrap gap-2">
            <TouchButton loading={busy} onClick={() => void handlePlayOnHub(true)}>
              Vẫn phát ngay
            </TouchButton>
            <TouchButton variant="secondary" onClick={() => setQuietConfirm(false)}>
              Để sau
            </TouchButton>
          </div>
        </div>
      ) : null}

      {voice ? (
        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
          {deleteConfirm ? (
            <>
              <span className="text-sm font-semibold text-danger">Xóa bản thu này?</span>
              <div className="flex gap-2">
                <TouchButton variant="ghost" onClick={() => setDeleteConfirm(false)}>
                  Hủy
                </TouchButton>
                <TouchButton variant="danger" loading={busy} onClick={() => void handleDelete()}>
                  Xác nhận xóa
                </TouchButton>
              </div>
            </>
          ) : (
            <TouchButton
              variant="ghost"
              disabled={busy || isOffline}
              onClick={() => setDeleteConfirm(true)}
            >
              <Trash2 aria-hidden="true" className="h-4 w-4 text-danger" />
              <span className="text-danger">Xóa lời nhắn này</span>
            </TouchButton>
          )}
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={
            feedback.type === "ok"
              ? "rounded-subcard bg-safe-soft px-3.5 py-2.5 text-sm font-semibold text-safe"
              : "rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger"
          }
        >
          {feedback.msg}
        </p>
      ) : null}
    </SettingsSheet>
  );
}
