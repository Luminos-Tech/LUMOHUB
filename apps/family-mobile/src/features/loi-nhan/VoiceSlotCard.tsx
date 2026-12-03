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

  const slotVisual: Record<VoiceSlot, { bg: string; wave: string; icon: React.ReactNode }> = {
    greeting: { bg: colors.warmSoft, wave: colors.warm, icon: <Sun size={16} color={colors.warmInk} /> },
    health: { bg: colors.safeSoft, wave: colors.safe, icon: <HeartPulse size={16} color={colors.safeInk} /> },
    checkin: { bg: colors.accentSoft, wave: colors.accent, icon: <HandHeart size={16} color={colors.accentInk} /> },
    medicine: { bg: colors.dangerSoft, wave: colors.danger, icon: <Pill size={16} color={colors.dangerInk} /> },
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

  const syncTone = !voice ? "offline" : voice.synced_to_hub_at ? "safe" : "warn";
  const syncLabel = !voice ? "Chưa thu" : voice.synced_to_hub_at ? "Sẵn sàng" : "Chờ đồng bộ";

  return (
    <SurfaceCard style={{ padding: 12, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9, flex: 1, minWidth: 0 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: LUMO_RADIUS.subcard,
              backgroundColor: slotVisual[slot.slot_key].bg,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {slotVisual[slot.slot_key].icon}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <AppText variant="label" numberOfLines={1}>
              {slot.order} · {slot.label}
            </AppText>
            {!voice ? (
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                {slot.hint}
              </AppText>
            ) : null}
          </View>
        </View>
        <StatusBadge tone={syncTone} label={syncLabel} />
      </View>

      {voice ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.button,
            backgroundColor: colors.bgMuted,
            paddingHorizontal: 10,
            paddingVertical: 6,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 3, height: 16 }}>
            {WAVE_BARS.map((pct, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: `${pct}%`,
                  borderRadius: 4,
                  backgroundColor: slotVisual[slot.slot_key].wave,
                  opacity: busy ? 1 : 0.65,
                }}
              />
            ))}
          </View>
          <AppText variant="num" color={colors.textSecondary} style={{ fontSize: 12, flexShrink: 0 }}>
            {formatDurationSec(voice.duration_ms)}
          </AppText>
        </View>
      ) : null}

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

      {voice ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchButton
            variant="primary"
            size="sm"
            style={{ flex: 1 }}
            disabled={busy || !hubId || isOffline}
            loading={busy}
            icon={<Volume2 size={14} color={colors.onAccent} />}
            onPress={() => void handleQuickPlay(false)}
          >
            Phát về Hub
          </TouchButton>
          <TouchButton
            pill
            variant="secondary"
            size="sm"
            style={{ flex: 1 }}
            icon={<SlidersHorizontal size={14} color={colors.accentInk} />}
            onPress={onOpenSheet}
          >
            Nghe &amp; Sửa
          </TouchButton>
        </View>
      ) : (
        <TouchButton
          pill
          variant="secondary"
          size="sm"
          fullWidth
          disabled={isOffline}
          icon={<Mic size={15} color={colors.accentInk} />}
          onPress={onOpenSheet}
        >
          Thu lời nhắn
        </TouchButton>
      )}
    </SurfaceCard>
  );
}
