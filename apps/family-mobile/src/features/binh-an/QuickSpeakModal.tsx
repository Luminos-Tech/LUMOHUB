import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Mic, Send, Type } from "lucide-react-native";
import {
  AudioCodec,
  LUMO_RADIUS,
  type QuickVoiceSummary,
  type VoiceRead,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { QuickSpeakVoiceTab } from "@/features/binh-an/QuickSpeakVoiceTab";
import { ApiError, apiClient } from "@/lib/api-client";

interface QuickSpeakModalProps {
  visible: boolean;
  householdId: number;
  hubId: number | null;
  codec?: AudioCodec;
  voices: VoiceRead[];
  quickVoices?: QuickVoiceSummary[];
  onVoicesChanged: () => Promise<void>;
  onClose: () => void;
}

export function QuickSpeakModal({
  visible,
  householdId,
  hubId,
  codec = "pcm_24k",
  voices,
  quickVoices,
  onVoicesChanged,
  onClose,
}: QuickSpeakModalProps) {
  const { colors } = useLumoTheme();
  const [tab, setTab] = useState<"tts" | "voice">("tts");
  const [text, setText] = useState("Ba mẹ ơi, nhớ uống nước ấm và nghỉ ngơi nhé!");
  const [sending, setSending] = useState(false);
  const [quietPending, setQuietPending] = useState<{ mode: "tts" | "voice_slot"; voiceId?: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg(null);
    setQuietPending(null);
  }, [visible]);

  const sendSpeak = async (mode: "tts" | "voice_slot", overrideQuietHours: boolean, voiceId?: number) => {
    if (!hubId) {
      setErrorMsg("Bạn cần ghép nối LUMO Hub trước khi gửi lời hỏi thăm.");
      return;
    }
    if (mode === "tts" && !text.trim()) {
      setErrorMsg("Vui lòng nhập lời nhắn ngắn muốn gửi về Hub.");
      return;
    }
    setSending(true);
    setErrorMsg(null);
    try {
      await apiClient.speakNow(hubId, {
        mode,
        text: mode === "tts" ? text.trim() : null,
        voice_message_id: mode === "voice_slot" ? (voiceId ?? null) : null,
        override_quiet_hours: overrideQuietHours,
      });
      setQuietPending(null);
      if (mode === "tts") setText("");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietPending({ mode, voiceId });
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : "Chưa gửi được lời hỏi thăm.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <SettingsSheetModal
      visible={visible}
      title="Nói qua Hub"
      onClose={onClose}
    >
      <View
        style={{
          flexDirection: "row",
          borderRadius: LUMO_RADIUS.pill,
          backgroundColor: colors.bgMuted,
          padding: 3,
          gap: 4,
        }}
      >
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "tts" }}
          onPress={() => {
            setTab("tts");
            setErrorMsg(null);
          }}
          style={{
            flex: 1,
            minHeight: 44,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: tab === "tts" ? colors.surface : "transparent",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <Type size={14} color={tab === "tts" ? colors.text : colors.textSecondary} />
          <AppText variant="caption" color={tab === "tts" ? colors.text : colors.textSecondary}>
            Gõ chữ
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "voice" }}
          onPress={() => {
            setTab("voice");
            setErrorMsg(null);
          }}
          style={{
            flex: 1,
            minHeight: 44,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: tab === "voice" ? colors.surface : "transparent",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <Mic size={14} color={tab === "voice" ? colors.text : colors.textSecondary} />
          <AppText variant="caption" color={tab === "voice" ? colors.text : colors.textSecondary}>
            Ghi âm
          </AppText>
        </Pressable>
      </View>

      {tab === "tts" ? (
        <View style={{ gap: 12 }}>
          <AppTextInput
            multiline
            numberOfLines={3}
            maxLength={300}
            value={text}
            onChangeText={setText}
            placeholder="Nhập lời nhắn..."
          />
          <View style={{ alignItems: "flex-end" }}>
            <TouchButton
              size="sm"
              loading={sending}
              disabled={!hubId || !text.trim()}
              icon={<Send size={15} color={colors.onAccent} />}
              onPress={() => void sendSpeak("tts", false)}
            >
              Phát
            </TouchButton>
          </View>
        </View>
      ) : (
        <QuickSpeakVoiceTab
          householdId={householdId}
          hubId={hubId}
          codec={codec}
          voices={voices}
          quickVoices={quickVoices}
          busy={sending}
          onBusyChange={setSending}
          onError={(msg) => setErrorMsg(msg)}
          onVoicesChanged={onVoicesChanged}
          onSendVoiceId={(id) => sendSpeak("voice_slot", false, id)}
        />
      )}

      {quietPending ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.warnSoft, padding: 12, gap: 10 }}>
          <AppText variant="label">Đang trong Giờ yên tĩnh. Vẫn phát?</AppText>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
            <TouchButton size="sm" variant="secondary" onPress={() => setQuietPending(null)}>
              Để sau
            </TouchButton>
            <TouchButton
              size="sm"
              loading={sending}
              onPress={() => void sendSpeak(quietPending.mode, true, quietPending.voiceId)}
            >
              Phát
            </TouchButton>
          </View>
        </View>
      ) : null}

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
          <AppText variant="label" color={colors.dangerInk}>
            {errorMsg}
          </AppText>
        </View>
      ) : null}
    </SettingsSheetModal>
  );
}
