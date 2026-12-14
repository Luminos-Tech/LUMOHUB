import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { LUMO_RADIUS, WEEKDAY_BITS, type ScheduleRead, type ScheduleType } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";

interface ScheduleDayStripProps {
  schedules: ScheduleRead[];
  timezone: string;
  selectedBit: number | null;
  onSelectBit: (bit: number | null) => void;
}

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
          : t === "evening_care"
            ? colors.plum
            : colors.accent;

  return (
    <View style={{ gap: 6 }}>
      {selectedBit !== null ? (
        <View style={{ alignItems: "flex-end" }}>
          <Pressable accessibilityRole="button" onPress={() => onSelectBit(null)}>
            <AppText variant="caption" color={colors.accentInk} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
              Hiện tất cả
            </AppText>
          </Pressable>
        </View>
      ) : null}

      <SurfaceCard style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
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
                  minHeight: 50,
                  borderRadius: 16,
                  backgroundColor: active
                    ? colors.accent
                    : day.isToday
                      ? colors.accentSoft
                      : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  paddingVertical: 5,
                }}
              >
                <AppText
                  variant="caption"
                  color={active ? colors.onAccent : day.isToday ? colors.accentInk : colors.textSecondary}
                  style={{ fontSize: 10, lineHeight: 12 }}
                >
                  {day.label}
                </AppText>
                <AppText
                  variant="num"
                  color={active ? colors.onAccent : day.isToday ? colors.accentInk : colors.text}
                  style={{ fontSize: 13.5, lineHeight: 16 }}
                >
                  {day.dayNum}
                </AppText>
                <View style={{ height: 5, flexDirection: "row", alignItems: "center", gap: 2 }}>
                  {dots.map((c, idx) => (
                    <View
                      key={idx}
                      style={{
                        width: 4,
                        height: 4,
                        borderRadius: LUMO_RADIUS.pill,
                        backgroundColor: active ? colors.onAccent : c,
                      }}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </SurfaceCard>
    </View>
  );
}
