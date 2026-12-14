import React, { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Mic, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, type VoiceRead, type VoiceSlotMeta } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatDurationSec } from "@/lib/format";

interface VoiceSlotCardProps {
  slot: VoiceSlotMeta;
  voice: VoiceRead | undefined;
  hubId: number | null;
  isOffline: boolean;
  showDivider?: boolean;
  onOpenSheet: () => void;
}

const WAVE_BARS = [42, 72, 54, 92, 68, 46, 86, 62, 48, 78, 56, 40] as const;

export function VoiceSlotCard({
  slot,
  voice,
  hubId,
  isOffline,
  showDivider = false,
  onOpenSheet,
}: VoiceSlotCardProps) {
  const { colors } = useLumoTheme();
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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh phát về Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm(true);
      } else {
        setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa phát được về Hub." });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={{
        paddingHorizontal: 15,
        paddingVertical: 13,
        gap: 8,
        borderTopWidth: showDivider ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          onPress={onOpenSheet}
          style={{ flex: 1, minWidth: 0, gap: 4 }}
        >
          <AppText variant="label" numberOfLines={1}>{slot.label}</AppText>
          {voice ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 64, flexDirection: "row", alignItems: "center", gap: 2, height: 14, flexShrink: 0 }}>
                {WAVE_BARS.map((pct, i) => (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      height: `${pct}%`,
                      borderRadius: 3,
                      backgroundColor: colors.accent,
                      opacity: busy ? 1 : 0.65,
                    }}
                  />
                ))}
              </View>
              <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 5 }}>
                <AppText variant="num" color={colors.textSecondary} style={{ fontSize: 12 }}>
                  {formatDurationSec(voice.duration_ms)}
                </AppText>
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: voice.synced_to_hub_at ? colors.safeInk : colors.warnInk,
                  }}
                />
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {voice.synced_to_hub_at ? "Đã đồng bộ" : "Chờ đồng bộ"}
                </AppText>
              </View>
            </View>
          ) : (
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {slot.hint}
            </AppText>
          )}
        </Pressable>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {voice ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Phát ${slot.label} về Hub`}
                disabled={busy || !hubId || isOffline}
                onPress={() => void handleQuickPlay(false)}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: colors.accent,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: busy || !hubId || isOffline ? 0.45 : 1,
                }}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Volume2 size={18} color={colors.onAccent} />
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Thu lại hoặc nghe ${slot.label}`}
                disabled={isOffline}
                onPress={onOpenSheet}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: colors.bgMuted,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: isOffline ? 0.45 : 1,
                }}
              >
                <Mic size={17} color={colors.textSecondary} />
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Thu lời nhắn ${slot.label}`}
              disabled={isOffline}
              onPress={onOpenSheet}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: colors.danger,
                alignItems: "center",
                justifyContent: "center",
                opacity: isOffline ? 0.45 : 1,
              }}
            >
              <Mic size={18} color={colors.onAccent} />
            </Pressable>
          )}
        </View>
      </View>

      {quietConfirm ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: colors.warnSoft,
            padding: 10,
            gap: 8,
          }}
        >
          <AppText variant="caption" color={colors.text} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
            Đang trong Giờ yên tĩnh. Vẫn phát về Hub ngay?
          </AppText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton size="sm" style={{ flex: 1 }} loading={busy} onPress={() => void handleQuickPlay(true)}>
              Phát ngay
            </TouchButton>
            <TouchButton size="sm" variant="secondary" style={{ flex: 1 }} onPress={() => setQuietConfirm(false)}>
              Để sau
            </TouchButton>
          </View>
        </View>
      ) : null}

      {feedback ? (
        <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
          {feedback.msg}
        </AppText>
      ) : null}
    </View>
  );
}

