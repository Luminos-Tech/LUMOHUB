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
  const timeText = h > 0 ? (m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`) : `${m} phút`;
  return isTomorrow ? `Ngày mai · Còn ${timeText}` : diffMin === 0 ? "Sắp phát ngay bây giờ" : `Còn ${timeText}`;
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
    <SurfaceCard ambient style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <StatusBadge
          tone={nextSchedule ? "accent" : "offline"}
          label={nextSchedule ? "Lịch nhắc tiếp theo" : "Chưa bật lịch nào"}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <CalendarClock size={14} color={colors.accentInk} />
          <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
            Đang bật {enabledCount}/{totalCount} lịch
          </AppText>
        </View>
      </View>

      {nextSchedule ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 12, rowGap: 4 }}>
            <AppText
              variant="num"
              color={colors.accentInk}
              style={{ fontSize: 30, lineHeight: 36 }}
            >
              {nextSchedule.time_of_day}
            </AppText>
            <AppText variant="h1" style={{ flex: 1, minWidth: 160 }}>
              {nextSchedule.title}
            </AppText>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Clock size={14} color={colors.accentInk} />
              <AppText variant="caption" color={colors.text} style={{ fontFamily: "BeVietnamPro_700Bold" }}>
                {countdownLabelVi(nextSchedule.time_of_day)}
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {formatDaysMaskVi(nextSchedule.days_mask)}
            </AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              {nextSchedule.voice_message_id ? (
                <Mic size={14} color={colors.safeInk} />
              ) : (
                <Volume2 size={14} color={colors.accentInk} />
              )}
              <AppText variant="caption" color={colors.textSecondary}>
                {voiceTitle ? `Giọng gia đình (${voiceTitle})` : "Giọng đọc LUMO"}
              </AppText>
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: 4 }}>
          <AppText variant="hero">Lịch nhắc chăm sóc hằng ngày</AppText>
          <AppText variant="secondary">
            Đặt giờ để LUMO Hub chủ động chào buổi sáng, nhắc uống thuốc hoặc mời ba mẹ điểm danh.
          </AppText>
        </View>
      )}

      <TouchButton
        size="md"
        fullWidth
        icon={<Plus size={16} color={colors.onAccent} />}
        onPress={onAdd}
      >
        Thêm lịch mới
      </TouchButton>
    </SurfaceCard>
  );
}
