import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Send, Volume2, X } from "lucide-react-native";
import { LUMO_RADIUS, type VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";

interface QuickSpeakModalProps {
  visible: boolean;
  hubId: number | null;
  voices: VoiceRead[];
  onClose: () => void;
}

export function QuickSpeakModal({ visible, hubId, voices, onClose }: QuickSpeakModalProps) {
  const { colors } = useLumoTheme();
  const [text, setText] = useState("");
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
      setFeedback({ type: "err", msg: "Nhà mình chưa ghép nối LUMO Hub." });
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
      if (mode === "tts") setText("");
      setFeedback({ type: "ok", msg: "Đã gửi lời hỏi thăm về LUMO Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietPending({ mode, voiceId });
      } else {
        setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa gửi được lời nhắn về Hub." });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 18,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.surface,
          }}
        >
          <AppText variant="h2" style={{ flex: 1 }} numberOfLines={1}>Gửi lời hỏi thăm về Hub</AppText>
          <TouchButton variant="ghost" accessibilityLabel="Đóng hộp thoại gửi lời hỏi thăm" icon={<X size={20} color={colors.text} />} onPress={onClose}>
            Đóng
          </TouchButton>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 16 }}>

          <SurfaceCard style={{ gap: 12 }}>
            <AppText variant="label">Đọc câu thoại bằng giọng LUMO</AppText>
            <TextInput
              multiline
              numberOfLines={3}
              maxLength={300}
              value={text}
              onChangeText={setText}
              placeholder="Ví dụ: Ba mẹ nhớ uống nước ấm và nghỉ trưa nhé!"
              placeholderTextColor={colors.textMuted}
              style={{
                minHeight: 84,
                borderRadius: LUMO_RADIUS.subcard,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                padding: 12,
                fontSize: 16,
                color: colors.text,
                textAlignVertical: "top",
              }}
            />
            <TouchButton size="lg" fullWidth loading={sending} disabled={!hubId} icon={<Send size={18} color={colors.onAccent} />} onPress={() => void sendSpeak("tts", false)}>
              Phát câu này về Hub
            </TouchButton>
          </SurfaceCard>

          {voices.length > 0 ? (
            <SurfaceCard style={{ gap: 10 }}>
              <AppText variant="label">Hoặc phát nhanh bản ghi giọng gia đình</AppText>
              {voices.map((v) => (
                <TouchButton key={v.id} variant="secondary" fullWidth disabled={sending || !hubId} icon={<Volume2 size={18} color={colors.accentInk} />} onPress={() => void sendSpeak("voice_slot", false, v.id)}>
                  {v.title}
                </TouchButton>
              ))}
            </SurfaceCard>
          ) : null}

          {quietPending ? (
            <SurfaceCard tone="warn" style={{ gap: 10 }}>
              <AppText variant="label">Hiện đang trong Giờ yên tĩnh ban đêm. Bạn có muốn phát ngay lên Hub không?</AppText>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <TouchButton loading={sending} style={{ flex: 1 }} onPress={() => void sendSpeak(quietPending.mode, true, quietPending.voiceId)}>Vẫn phát ngay</TouchButton>
                <TouchButton variant="secondary" style={{ flex: 1 }} onPress={() => setQuietPending(null)}>Để sau</TouchButton>
              </View>
            </SurfaceCard>
          ) : null}

          {feedback ? (
            <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 12 }}>
              <AppText variant="label" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{feedback.msg}</AppText>
            </View>
          ) : null}
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
