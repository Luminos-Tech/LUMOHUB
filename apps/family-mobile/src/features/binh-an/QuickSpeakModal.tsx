import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Send, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, type QuickVoiceSummary, type VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";

interface QuickSpeakModalProps {
  visible: boolean;
  hubId: number | null;
  voices: VoiceRead[];
  quickVoices?: QuickVoiceSummary[];
  onClose: () => void;
}

export function QuickSpeakModal({
  visible,
  hubId,
  voices,
  quickVoices,
  onClose,
}: QuickSpeakModalProps) {
  const { colors } = useLumoTheme();
  const [text, setText] = useState("Ba mẹ ơi, nhớ uống nước ấm và nghỉ ngơi nhé!");
  const [sending, setSending] = useState(false);
  const [quietPending, setQuietPending] = useState<{ mode: "tts" | "voice_slot"; voiceId?: number } | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!visible) return;
    setFeedback(null);
    setQuietPending(null);
  }, [visible]);

  const sendSpeak = async (mode: "tts" | "voice_slot", overrideQuietHours: boolean, voiceId?: number) => {
    if (!hubId) {
      setFeedback({ type: "err", msg: "Bạn cần ghép nối LUMO Hub trước khi gửi lời hỏi thăm." });
      return;
    }
    if (mode === "tts" && !text.trim()) {
      setFeedback({ type: "err", msg: "Vui lòng nhập lời nhắn ngắn muốn gửi về Hub." });
      return;
    }
    setSending(true);
    setFeedback(null);
    try {
      await apiClient.speakNow(hubId, {
        mode,
        text: mode === "tts" ? text.trim() : null,
        voice_message_id: mode === "voice_slot" ? (voiceId ?? null) : null,
        override_quiet_hours: overrideQuietHours,
      });
      setQuietPending(null);
      setFeedback({ type: "ok", msg: "Đã gửi lời hỏi thăm tới LUMO Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietPending({ mode, voiceId });
      } else {
        setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa gửi được lời hỏi thăm." });
      }
    } finally {
      setSending(false);
    }
  };

  const voiceItems = quickVoices && quickVoices.length > 0 ? quickVoices : voices;

  return (
    <SettingsSheetModal
      visible={visible}
      title="Gửi lời hỏi thăm về Hub"
      onClose={onClose}
    >
      <SurfaceCard style={{ gap: 12 }}>
        <AppTextInput
          label="Nhắn bằng giọng đọc LUMO (tối đa 300 chữ)"
          multiline
          numberOfLines={3}
          maxLength={300}
          value={text}
          onChangeText={setText}
          placeholder="Ví dụ: Ba mẹ ơi, nhớ uống nước ấm và nghỉ ngơi nhé!"
        />
        <TouchButton
          size="lg"
          fullWidth
          loading={sending}
          disabled={!hubId || !text.trim()}
          icon={<Send size={18} color={colors.onAccent} />}
          onPress={() => void sendSpeak("tts", false)}
        >
          Phát ngay lên Hub
        </TouchButton>
      </SurfaceCard>

      {voiceItems.length > 0 ? (
        <SurfaceCard style={{ gap: 10 }}>
          <AppText variant="label" color={colors.textSecondary}>
            Hoặc phát bản thu giọng gia đình
          </AppText>
          {voiceItems.map((v) => (
            <TouchButton
              key={v.id}
              variant="secondary"
              fullWidth
              disabled={sending || !hubId}
              icon={<Volume2 size={17} color={colors.accentInk} />}
              onPress={() => void sendSpeak("voice_slot", false, v.id)}
            >
              {v.title}
            </TouchButton>
          ))}
        </SurfaceCard>
      ) : null}

      {quietPending ? (
        <SurfaceCard tone="warn" style={{ gap: 10 }}>
          <AppText variant="label">
            Nhà ba mẹ đang trong Giờ yên tĩnh ban đêm. Bạn có muốn chắc chắn phát lên Hub ngay không?
          </AppText>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchButton
              loading={sending}
              style={{ flex: 1 }}
              onPress={() => void sendSpeak(quietPending.mode, true, quietPending.voiceId)}
            >
              Vẫn phát ngay
            </TouchButton>
            <TouchButton variant="secondary" style={{ flex: 1 }} onPress={() => setQuietPending(null)}>
              Để sau
            </TouchButton>
          </View>
        </SurfaceCard>
      ) : null}

      {feedback ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft,
            padding: 12,
          }}
        >
          <AppText variant="label" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
            {feedback.msg}
          </AppText>
        </View>
      ) : null}
    </SettingsSheetModal>
  );
}
