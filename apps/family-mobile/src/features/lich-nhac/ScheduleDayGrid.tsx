import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { Mic, Plus, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleRead, type ScheduleType } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { getScheduleHourRange, getZoneClockMeta, parseScheduleMinutes } from "@/features/lich-nhac/calendar-clock";

interface ScheduleDayGridProps {
  schedules: ScheduleRead[];
  timezone: string;
  activeDayBit: number;
  nowMs: number;
  voiceTitleById: Map<number, string>;
  onQuickAdd: (timeOfDay: string, daysMask: number) => void;
  onEdit: (item: ScheduleRead) => void;
}

const ROW_HEIGHT = 54;

export function ScheduleDayGrid({
  schedules,
  timezone,
  activeDayBit,
  nowMs,
  voiceTitleById,
  onQuickAdd,
  onEdit,
}: ScheduleDayGridProps) {
  const { colors } = useLumoTheme();
  const { todayBit, nowMinutes } = useMemo(() => getZoneClockMeta(timezone, nowMs), [timezone, nowMs]);
  const { startHour, hours } = useMemo(() => getScheduleHourRange(schedules), [schedules]);

  const dayEvents = useMemo(() => {
    return schedules
      .filter((s) => (s.days_mask & activeDayBit) !== 0)
      .map((item) => ({ item, minutes: parseScheduleMinutes(item.time_of_day) }))
      .sort((a, b) => a.minutes - b.minutes);
  }, [schedules, activeDayBit]);

  const paletteByType = (t: ScheduleType) =>
    t === "morning_greeting"
      ? { bg: colors.warmSoft, bar: colors.warm, fg: colors.warmInk }
      : t === "medicine"
        ? { bg: colors.dangerSoft, bar: colors.danger, fg: colors.dangerInk }
        : t === "checkin_prompt"
          ? { bg: colors.safeSoft, bar: colors.safe, fg: colors.safeInk }
          : t === "evening_care"
            ? { bg: colors.plumSoft, bar: colors.plum, fg: colors.plumInk }
            : { bg: colors.accentSoft, bar: colors.accent, fg: colors.accentInk };

  const totalHeight = hours.length * ROW_HEIGHT;
  const nowTop = ((nowMinutes - startHour * 60) / 60) * ROW_HEIGHT;
  const showNow = activeDayBit === todayBit && nowMinutes >= startHour * 60 && nowTop <= totalHeight;

  return (
    <SurfaceCard style={{ padding: 0, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", height: totalHeight }}>
        <View style={{ width: 50, paddingTop: 2 }}>
          {hours.map((h) => (
            <View key={h} style={{ height: ROW_HEIGHT, paddingRight: 8, alignItems: "flex-end" }}>
              <AppText variant="num" color={colors.textMuted} style={{ fontSize: 10.5, lineHeight: 14 }}>
                {`${String(h).padStart(2, "0")}:00`}
              </AppText>
            </View>
          ))}
        </View>

        <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border, position: "relative" }}>
          {hours.map((h) => {
            const hhmm = `${String(h).padStart(2, "0")}:00`;
            return (
              <Pressable
                key={h}
                accessibilityRole="button"
                accessibilityLabel={`Thêm lịch lúc ${hhmm}`}
                onPress={() => onQuickAdd(hhmm, activeDayBit)}
                style={({ pressed }) => ({
                  height: ROW_HEIGHT,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                  backgroundColor: pressed ? colors.accentSoft : "transparent",
                  paddingHorizontal: 8,
                  paddingTop: 6,
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3, opacity: 0.35 }}>
                  <Plus size={11} color={colors.textMuted} />
                  <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 10 }}>
                    {hhmm}
                  </AppText>
                </View>
              </Pressable>
            );
          })}

          {showNow ? (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: nowTop,
                left: -4,
                right: 0,
                flexDirection: "row",
                alignItems: "center",
                zIndex: 20,
              }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger }} />
              <View style={{ flex: 1, height: 2, backgroundColor: colors.danger }} />
            </View>
          ) : null}

          {dayEvents.map(({ item, minutes }) => {
            const top = Math.max(2, ((minutes - startHour * 60) / 60) * ROW_HEIGHT);
            const tone = paletteByType(item.schedule_type);
            const srcLabel = item.voice_message_id
              ? (voiceTitleById.get(item.voice_message_id) ?? "Bản thu")
              : "Giọng LUMO";
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`Chỉnh sửa ${item.title} lúc ${item.time_of_day}`}
                onPress={() => onEdit(item)}
                style={{
                  position: "absolute",
                  top,
                  left: 4,
                  right: 6,
                  height: 46,
                  zIndex: 10,
                  borderRadius: LUMO_RADIUS.button - 4,
                  borderLeftWidth: 3.5,
                  borderLeftColor: tone.bar,
                  backgroundColor: tone.bg,
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                  justifyContent: "center",
                  opacity: item.is_enabled ? 1 : 0.5,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <AppText variant="num" color={tone.fg} style={{ fontSize: 10.5, lineHeight: 13 }}>
                    {item.time_of_day}
                  </AppText>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 1 }}>
                    {item.voice_message_id ? <Mic size={11} color={tone.fg} /> : <Volume2 size={11} color={tone.fg} />}
                    <AppText variant="caption" color={tone.fg} numberOfLines={1} style={{ fontSize: 10, flexShrink: 1 }}>
                      {srcLabel}
                    </AppText>
                  </View>
                </View>
                <AppText
                  variant="label"
                  color={tone.fg}
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    lineHeight: 15,
                    textDecorationLine: item.is_enabled ? "none" : "line-through",
                  }}
                >
                  {item.title}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SurfaceCard>
  );
}
