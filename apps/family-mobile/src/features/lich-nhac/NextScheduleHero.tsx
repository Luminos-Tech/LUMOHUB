import React from "react";
import { View } from "react-native";
import { CalendarClock, Clock, Mic, Plus, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDaysMaskVi, formatShortDate } from "@/lib/format";
import { useHubHeroTone } from "@/lib/use-hub-hero-tone";

interface NextScheduleHeroProps {
  nextSchedule: ScheduleRead | null;
  enabledCount: number;
  totalCount: number;
  voiceTitle: string | null;
  onAdd: () => void;
}

function countdownLabelVi(hhmm: string): string {
  const [hhStr, mmStr] = hhmm.split(":");
  const targetH = Number(hhStr);
  const targetM = Number(mmStr);
  if (!Number.isFinite(targetH) || !Number.isFinite(targetM)) return "Hôm nay";

  const now = new Date();
  const nowTotal = now.getHours() * 60 + now.getMinutes();
  const targetTotal = targetH * 60 + targetM;
  const diffMin = targetTotal >= nowTotal ? targetTotal - nowTotal : 24 * 60 - nowTotal + targetTotal;
  const isTomorrow = targetTotal < nowTotal;

  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  const timeText = h > 0 ? (m > 0 ? `${h}g ${m}p` : `${h}g`) : `${m}p`;
  return isTomorrow ? `Ngày mai · ${timeText}` : diffMin === 0 ? "Sắp phát" : `Còn ${timeText}`;
}

export function NextScheduleHero({
  nextSchedule,
  enabledCount,
  totalCount,
  voiceTitle,
  onAdd,
}: NextScheduleHeroProps) {
  const { colors } = useLumoTheme();
  const heroTone = useHubHeroTone();

  return (
    <SurfaceCard heroDark ambientTone={heroTone} style={{ padding: 14 }}>
      <HeroWaveBg />
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <StatusBadge
              tone={nextSchedule ? "safe" : "offline"}
              label={nextSchedule ? "Lịch tiếp theo" : "Chưa bật lịch"}
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <CalendarClock size={13} color={colors.heroAccent} />
              <AppText variant="caption" color={colors.heroTextSecondary} style={{ fontVariant: ["tabular-nums"] }}>
                Bật {enabledCount}/{totalCount}
              </AppText>
            </View>
          </View>
          <TouchButton variant="warm" size="sm" icon={<Plus size={14} color={colors.warmPopInk} />} onPress={onAdd}>
            Thêm
          </TouchButton>
        </View>

        {nextSchedule ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
              <AppText
                variant="num"
                color={colors.heroText}
                style={{ fontSize: 27, lineHeight: 31, flexShrink: 0 }}
              >
                {nextSchedule.time_of_day}
              </AppText>
              <AppText variant="h2" color={colors.heroText} numberOfLines={2} style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                {nextSchedule.title}
              </AppText>
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmPop, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Clock size={12} color={colors.warmPopInk} />
                <AppText variant="caption" color={colors.warmPopInk} style={{ fontFamily: "BeVietnamPro_700Bold", fontSize: 11 }}>
                  {countdownLabelVi(nextSchedule.time_of_day)}
                </AppText>
              </View>
              <AppText variant="caption" color={colors.heroTextSecondary}>
                {nextSchedule.scheduled_date
                  ? `Ngày ${formatShortDate(nextSchedule.scheduled_date)}`
                  : formatDaysMaskVi(nextSchedule.days_mask)}
              </AppText>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 }}>
                {nextSchedule.voice_message_id ? (
                  <Mic size={13} color={colors.heroSafe} />
                ) : (
                  <Volume2 size={13} color={colors.heroAccent} />
                )}
                <AppText variant="caption" color={colors.heroTextSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {voiceTitle ?? "Giọng LUMO"}
                </AppText>
              </View>
            </View>
          </View>
        ) : (
          <View style={{ gap: 4 }}>
            <AppText variant="h1" color={colors.heroText}>Lịch nhắc hằng ngày</AppText>
            <AppText variant="secondary" color={colors.heroTextSecondary}>
              Đặt giờ để LUMO Hub tự phát nhắc ba mẹ.
            </AppText>
          </View>
        )}
      </View>
    </SurfaceCard>
  );
}
