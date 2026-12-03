import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { LUMO_RADIUS, WEEKDAY_BITS, type ScheduleRead, type ScheduleType } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";

export type SchedulePeriod = "all" | "morning" | "afternoon" | "evening";

interface ScheduleDayStripProps {
  schedules: ScheduleRead[];
  timezone: string;
  selectedBit: number | null;
  onSelectBit: (bit: number | null) => void;
  period: SchedulePeriod;
  onChangePeriod: (next: SchedulePeriod) => void;
  periodCounts: Record<SchedulePeriod, number>;
}

const PERIOD_PILLS: readonly { key: SchedulePeriod; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "morning", label: "Sáng" },
  { key: "afternoon", label: "Trưa" },
  { key: "evening", label: "Tối" },
];

function getWeekDaysMeta(timeZone: string) {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  let d = now.getDate();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    y = Number(parts.find((p) => p.type === "year")?.value ?? y);
    m = Number(parts.find((p) => p.type === "month")?.value ?? m);
    d = Number(parts.find((p) => p.type === "day")?.value ?? d);
  } catch {
    // Fallback to device clock
  }
  const todayUtc = new Date(Date.UTC(y, m - 1, d));
  const monOffset = (todayUtc.getUTCDay() + 6) % 7;
  return WEEKDAY_BITS.map((wb, idx) => {
    const dt = new Date(todayUtc);
    dt.setUTCDate(todayUtc.getUTCDate() - monOffset + idx);
    return {
      ...wb,
      dayNum: dt.getUTCDate(),
      isToday: idx === monOffset,
    };
  });
}

export function ScheduleDayStrip({
  schedules,
  timezone,
  selectedBit,
  onSelectBit,
  period,
  onChangePeriod,
  periodCounts,
}: ScheduleDayStripProps) {
  const { colors } = useLumoTheme();
  const days = useMemo(() => getWeekDaysMeta(timezone), [timezone]);

  const dotColorByType = (t: ScheduleType) =>
    t === "morning_greeting"
      ? colors.warm
      : t === "medicine"
        ? colors.danger
        : t === "checkin_prompt"
          ? colors.safe
          : colors.plum;

  return (
    <View style={{ gap: 10 }}>
      <SurfaceCard style={{ paddingHorizontal: 8, paddingVertical: 10 }}>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {days.map((day) => {
            const active = selectedBit === day.bit;
            const matched = schedules.filter(
              (s) => s.is_enabled && (s.days_mask & day.bit) !== 0
            );
            const dots = Array.from(new Set(matched.map((s) => dotColorByType(s.schedule_type)))).slice(0, 3);

            return (
              <Pressable
                key={day.bit}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Lọc lịch ${day.label} ngày ${day.dayNum}`}
                onPress={() => onSelectBit(active ? null : day.bit)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 58,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: active
                    ? colors.heroSurface
                    : day.isToday
                      ? colors.accentSoft
                      : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  paddingVertical: 6,
                }}
              >
                <AppText
                  variant="caption"
                  color={active ? colors.heroTextSecondary : day.isToday ? colors.accentInk : colors.textSecondary}
                  style={{ fontSize: 10.5, lineHeight: 13 }}
                >
                  {day.label}
                </AppText>
                <AppText
                  variant="num"
                  color={active ? colors.heroText : day.isToday ? colors.accentInk : colors.text}
                  style={{ fontSize: 13.5, lineHeight: 16 }}
                >
                  {day.dayNum}
                </AppText>
                <View style={{ height: 6, flexDirection: "row", alignItems: "center", gap: 2 }}>
                  {dots.map((c, idx) => (
                    <View
                      key={idx}
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: LUMO_RADIUS.pill,
                        backgroundColor: active ? colors.warmPop : c,
                      }}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </SurfaceCard>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {PERIOD_PILLS.map((p) => {
          const active = period === p.key;
          const count = periodCounts[p.key];
          return (
            <Pressable
              key={p.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChangePeriod(p.key)}
              style={{
                minHeight: 36,
                borderRadius: LUMO_RADIUS.pill,
                backgroundColor: active ? colors.heroSurface : colors.surface,
                paddingLeft: 11,
                paddingRight: 7,
                paddingVertical: 5,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <AppText
                variant="caption"
                color={active ? colors.heroText : colors.textSecondary}
                style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }}
              >
                {p.label}
              </AppText>
              <View
                style={{
                  minWidth: 20,
                  height: 20,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: active ? colors.warmPop : colors.bgMuted,
                  paddingHorizontal: 5,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText
                  variant="num"
                  color={active ? colors.warmPopInk : colors.textMuted}
                  style={{ fontSize: 11, lineHeight: 14 }}
                >
                  {count}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
