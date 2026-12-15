import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { isBirthdayOnDate, LUMO_RADIUS, scheduleAppliesOnDate, type ElderRead, type ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";

interface ScheduleMonthCalendarProps {
  monthYear: { year: number; month: number };
  selectedDateIso: string;
  todayIso: string;
  schedules: ScheduleRead[];
  elders?: ElderRead[];
  onChangeMonth: (next: { year: number; month: number }) => void;
  onSelectDate: (dateIso: string) => void;
}

const WEEKDAY_HEADERS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

function toIsoDate(y: number, m1: number, d: number): string {
  const dt = new Date(Date.UTC(y, m1 - 1, d));
  const yy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function ScheduleMonthCalendar({
  monthYear,
  selectedDateIso,
  todayIso,
  schedules,
  elders = [],
  onChangeMonth,
  onSelectDate,
}: ScheduleMonthCalendarProps) {
  const { colors } = useLumoTheme();
  const { year, month } = monthYear;

  const weeks = useMemo(() => {
    const firstUtcDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const startOffset = (firstUtcDay + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const list: { iso: string; dayNum: number; inMonth: boolean; hasEvent: boolean; hasBirthday: boolean }[] = [];
    for (let i = 0; i < totalCells; i++) {
      const dt = new Date(Date.UTC(year, month - 1, i - startOffset + 1));
      const iso = toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      const inMonth = dt.getUTCMonth() + 1 === month && dt.getUTCFullYear() === year;
      list.push({
        iso,
        dayNum: dt.getUTCDate(),
        inMonth,
        hasEvent: schedules.some((s) => scheduleAppliesOnDate(s, iso)),
        hasBirthday: elders.some((el) => isBirthdayOnDate(el.birth_date, iso)),
      });
    }
    const rows: (typeof list)[] = [];
    for (let r = 0; r < list.length; r += 7) {
      rows.push(list.slice(r, r + 7));
    }
    return rows;
  }, [year, month, schedules, elders]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
    onChangeMonth({ year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 });
  };

  const goToday = () => {
    const [yy = year, mm = month] = todayIso.split("-").map(Number);
    onChangeMonth({ year: yy, month: mm });
    onSelectDate(todayIso);
  };

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <AppText variant="h2">{`Tháng ${month}, ${year}`}</AppText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tháng trước"
            onPress={() => shiftMonth(-1)}
            style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}
          >
            <ChevronLeft size={18} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={goToday}
            style={{ minHeight: 28, paddingHorizontal: 10, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted, alignItems: "center", justifyContent: "center" }}
          >
            <AppText variant="caption" color={colors.textSecondary} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
              Hôm nay
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tháng sau"
            onPress={() => shiftMonth(1)}
            style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}
          >
            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>

      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row" }}>
          {WEEKDAY_HEADERS.map((label) => (
            <View key={label} style={{ flex: 1, alignItems: "center", paddingBottom: 4 }}>
              <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 11 }}>
                {label}
              </AppText>
            </View>
          ))}
        </View>

        {weeks.map((week, rowIdx) => (
          <View key={rowIdx} style={{ flexDirection: "row" }}>
            {week.map((cell) => {
              const isSelected = cell.iso === selectedDateIso;
              const isToday = cell.iso === todayIso;
              return (
                <View key={cell.iso} style={{ flex: 1, alignItems: "center", paddingVertical: 2 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Ngày ${cell.iso}`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      if (!cell.inMonth) {
                        const [yy = year, mm = month] = cell.iso.split("-").map(Number);
                        onChangeMonth({ year: yy, month: mm });
                      }
                      onSelectDate(cell.iso);
                    }}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: isSelected ? colors.accent : "transparent",
                      borderWidth: !isSelected && isToday ? 1 : 0,
                      borderColor: colors.accent,
                    }}
                  >
                    <AppText
                      variant="caption"
                      color={
                        isSelected
                          ? colors.onAccent
                          : isToday
                            ? colors.accentInk
                            : cell.inMonth
                              ? colors.text
                              : colors.textMuted
                      }
                      style={{
                        fontFamily: isSelected || isToday ? "BeVietnamPro_700Bold" : "BeVietnamPro_500Medium",
                        opacity: !isSelected && !isToday && !cell.inMonth ? 0.45 : 1,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {cell.dayNum}
                    </AppText>
                    {cell.hasEvent || cell.hasBirthday ? (
                      <View
                        style={{
                          position: "absolute",
                          bottom: 3,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 2,
                        }}
                      >
                        {cell.hasEvent ? (
                          <View
                            style={{
                              width: 4,
                              height: 4,
                              borderRadius: 2,
                              backgroundColor: isSelected ? colors.onAccent : colors.accent,
                            }}
                          />
                        ) : null}
                        {cell.hasBirthday ? (
                          <View
                            style={{
                              width: 4,
                              height: 4,
                              borderRadius: 2,
                              backgroundColor: isSelected ? colors.warmPop : colors.warm,
                            }}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </SurfaceCard>
  );
}
