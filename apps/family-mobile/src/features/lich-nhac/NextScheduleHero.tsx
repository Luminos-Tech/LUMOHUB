import React from "react";
import { View } from "react-native";
import { CalendarClock, Clock, Mic, Plus, Volume2 } from "lucide-react-native";
import type { ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDaysMaskVi } from "@/lib/format";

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

  return (
    <SurfaceCard ambient style={{ padding: 13, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <StatusBadge
            tone={nextSchedule ? "accent" : "offline"}
            label={nextSchedule ? "Lịch tiếp theo" : "Chưa bật lịch"}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <CalendarClock size={13} color={colors.accentInk} />
            <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
              Bật {enabledCount}/{totalCount}
            </AppText>
          </View>
        </View>
        {nextSchedule ? (
          <TouchButton size="sm" icon={<Plus size={14} color={colors.onAccent} />} onPress={onAdd}>
            Thêm
          </TouchButton>
        ) : null}
      </View>

      {nextSchedule ? (
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
            <AppText
              variant="num"
              color={colors.accentInk}
              style={{ fontSize: 26, lineHeight: 30, flexShrink: 0 }}
            >
              {nextSchedule.time_of_day}
            </AppText>
            <AppText variant="h2" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
              {nextSchedule.title}
            </AppText>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Clock size={13} color={colors.accentInk} />
              <AppText variant="caption" color={colors.text} style={{ fontFamily: "BeVietnamPro_700Bold" }}>
                {countdownLabelVi(nextSchedule.time_of_day)}
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {formatDaysMaskVi(nextSchedule.days_mask)}
            </AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 }}>
              {nextSchedule.voice_message_id ? (
                <Mic size={13} color={colors.safeInk} />
              ) : (
                <Volume2 size={13} color={colors.accentInk} />
              )}
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                {voiceTitle ?? "Giọng LUMO"}
              </AppText>
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <AppText variant="h1">Lịch nhắc hằng ngày</AppText>
          <AppText variant="secondary">
            Đặt giờ để LUMO Hub tự phát nhắc ba mẹ.
          </AppText>
          <TouchButton
            size="sm"
            fullWidth
            icon={<Plus size={15} color={colors.onAccent} />}
            onPress={onAdd}
          >
            Thêm lịch
          </TouchButton>
        </View>
      )}
    </SurfaceCard>
  );
}
