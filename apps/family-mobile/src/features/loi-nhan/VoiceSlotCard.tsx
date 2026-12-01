import React, { useState } from "react";
import { View } from "react-native";
import { HeartPulse, HandHeart, Mic, Pill, SlidersHorizontal, Sun, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, type VoiceRead, type VoiceSlot, type VoiceSlotMeta } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatDurationSec } from "@/lib/format";

interface VoiceSlotCardProps {
  slot: VoiceSlotMeta;
  voice: VoiceRead | undefined;
  hubId: number | null;
  isOffline: boolean;
  onOpenSheet: () => void;
}

const WAVE_BARS = [38, 65, 50, 88, 72, 44, 92, 68, 52, 82, 60, 42, 76, 56, 48, 64] as const;

export function VoiceSlotCard({
  slot,
  voice,
  hubId,
  isOffline,
  onOpenSheet,
}: VoiceSlotCardProps) {
  const { colors } = useLumoTheme();
  const [busy, setBusy] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const slotVisual: Record<VoiceSlot, { bg: string; icon: React.ReactNode }> = {
    greeting: { bg: colors.warnSoft, icon: <Sun size={18} color={colors.warnInk} /> },
    health: { bg: colors.safeSoft, icon: <HeartPulse size={18} color={colors.safeInk} /> },
    checkin: { bg: colors.accentSoft, icon: <HandHeart size={18} color={colors.accentInk} /> },
    medicine: { bg: colors.dangerSoft, icon: <Pill size={18} color={colors.dangerInk} /> },
  };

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
      ? `Sẵn sàng · ${formatDurationSec(voice.duration_ms)}`
      : `Đang đồng bộ · ${formatDurationSec(voice.duration_ms)}`;

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: LUMO_RADIUS.subcard,
              backgroundColor: slotVisual[slot.slot_key].bg,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {slotVisual[slot.slot_key].icon}
          </View>
          <AppText variant="caption" color={colors.textMuted} style={{ fontFamily: "BeVietnamPro_700Bold", flexShrink: 1 }}>
            MỤC {slot.order}
          </AppText>
        </View>
        <StatusBadge tone={syncTone} label={syncLabel} />
      </View>

      <View style={{ gap: 3 }}>
        <AppText variant="h2">{slot.label}</AppText>
        <AppText variant="secondary">{slot.hint}</AppText>
      </View>

      {voice ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.button,
            backgroundColor: colors.bgMuted,
            paddingHorizontal: 12,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 3, height: 22 }}>
            {WAVE_BARS.map((pct, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: `${pct}%`,
                  borderRadius: 4,
                  backgroundColor: busy ? colors.accentInk : colors.accent,
                  opacity: busy ? 1 : 0.65,
                }}
              />
            ))}
          </View>
          <AppText variant="num" color={colors.textSecondary} style={{ fontSize: 12, flexShrink: 0 }}>
            {formatDurationSec(voice.duration_ms)}
          </AppText>
        </View>
      ) : (
        <View style={{ borderLeftWidth: 2, borderLeftColor: colors.accentInk, paddingLeft: 10, paddingVertical: 2 }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ fontStyle: "italic" }}>
            Gợi ý đọc thử: &ldquo;{slot.samplePhrase}&rdquo;
          </AppText>
        </View>
      )}

      {quietConfirm ? (
        <SurfaceCard tone="warn" style={{ gap: 8, padding: 12 }}>
          <AppText variant="caption" color={colors.text} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
            Đang trong Giờ yên tĩnh. Vẫn phát lên Hub ngay?
          </AppText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton size="sm" style={{ flex: 1 }} loading={busy} onPress={() => void handleQuickPlay(true)}>
              Phát ngay
            </TouchButton>
            <TouchButton size="sm" variant="secondary" style={{ flex: 1 }} onPress={() => setQuietConfirm(false)}>
              Để sau
            </TouchButton>
          </View>
        </SurfaceCard>
      ) : null}

      {feedback ? (
        <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
          {feedback.msg}
        </AppText>
      ) : null}

      {voice ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchButton
            variant="primary"
            size="sm"
            style={{ flex: 1 }}
            disabled={busy || !hubId || isOffline}
            loading={busy}
            icon={<Volume2 size={15} color={colors.onAccent} />}
            onPress={() => void handleQuickPlay(false)}
          >
            Phát lên Hub
          </TouchButton>
          <TouchButton
            variant="secondary"
            size="sm"
            style={{ flex: 1 }}
            icon={<SlidersHorizontal size={15} color={colors.accentInk} />}
            onPress={onOpenSheet}
          >
            Nghe & Sửa
          </TouchButton>
        </View>
      ) : (
        <TouchButton
          variant="secondary"
          fullWidth
          disabled={isOffline}
          icon={<Mic size={16} color={colors.accentInk} />}
          onPress={onOpenSheet}
        >
          Mở Studio thu âm
        </TouchButton>
      )}
    </SurfaceCard>
  );
}
