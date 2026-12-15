import React from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react-native";
import { LUMO_RADIUS, WEEKDAY_BITS, addDaysIso } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDaysMaskVi, formatShortDate } from "@/lib/format";

interface ScheduleDateTimeFieldProps {
  mode: "date" | "repeat";
  onChangeMode: (mode: "date" | "repeat") => void;
  scheduledDate: string;
  todayIso: string;
  onChangeScheduledDate: (dateIso: string) => void;
  timeOfDay: string;
  onChangeTimeOfDay: (hhmm: string) => void;
  daysMask: number;
  onToggleDayBit: (bit: number) => void;
}

export function ScheduleDateTimeField({
  mode,
  onChangeMode,
  scheduledDate,
  todayIso,
  onChangeScheduledDate,
  timeOfDay,
  onChangeTimeOfDay,
  daysMask,
  onToggleDayBit,
}: ScheduleDateTimeFieldProps) {
  const { colors } = useLumoTheme();
  const tomorrowIso = addDaysIso(todayIso, 1);

  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View style={{ paddingTop: 8 }}>
        <Clock size={16} color={colors.textMuted} />
      </View>

      <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flexDirection: "row", borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted, padding: 3, gap: 2 }}>
            {(["date", "repeat"] as const).map((m) => {
              const active = mode === m;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  onPress={() => onChangeMode(m)}
                  style={{ minHeight: 30, paddingHorizontal: 10, borderRadius: LUMO_RADIUS.pill, backgroundColor: active ? colors.surface : "transparent", justifyContent: "center" }}
                >
                  <AppText variant="caption" color={active ? colors.text : colors.textSecondary}>
                    {m === "date" ? "Một ngày" : "Lặp tuần"}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={timeOfDay}
            onChangeText={onChangeTimeOfDay}
            keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
            maxLength={5}
            placeholder="08:00"
            placeholderTextColor={colors.textMuted}
            style={{
              fontFamily: "Manrope_700Bold",
              fontSize: 15,
              color: colors.text,
              minHeight: 38,
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            }}
          />
        </View>

        {mode === "date" ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 8, minHeight: 40 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Ngày trước" onPress={() => onChangeScheduledDate(addDaysIso(scheduledDate, -1))} style={{ padding: 6 }}>
                <ChevronLeft size={16} color={colors.textSecondary} />
              </Pressable>
              <AppText variant="label" color={colors.text} style={{ fontVariant: ["tabular-nums"] }}>
                {scheduledDate === todayIso ? `Hôm nay · ${formatShortDate(scheduledDate)}` : `Ngày ${formatShortDate(scheduledDate)}/${scheduledDate.slice(0, 4)}`}
              </AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="Ngày sau" onPress={() => onChangeScheduledDate(addDaysIso(scheduledDate, 1))} style={{ padding: 6 }}>
                <ChevronRight size={16} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={{ flexDirection: "row", gap: 6 }}>
              {[
                { iso: todayIso, label: "Hôm nay" },
                { iso: tomorrowIso, label: "Ngày mai" },
              ].map((preset) => {
                const active = scheduledDate === preset.iso;
                return (
                  <Pressable
                    key={preset.iso}
                    accessibilityRole="button"
                    onPress={() => onChangeScheduledDate(preset.iso)}
                    style={{ minHeight: 30, paddingHorizontal: 10, borderRadius: LUMO_RADIUS.pill, backgroundColor: active ? colors.accentSoft : colors.bgMuted, justifyContent: "center" }}
                  >
                    <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary}>
                      {preset.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 4 }}>
              {WEEKDAY_BITS.map((day) => {
                const active = (daysMask & day.bit) !== 0;
                return (
                  <Pressable
                    key={day.bit}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => onToggleDayBit(day.bit)}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: active ? colors.accent : colors.bgMuted,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <AppText variant="caption" color={active ? colors.onAccent : colors.textMuted} style={{ fontSize: 11.5 }}>
                      {day.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText variant="caption" color={colors.textMuted}>{formatDaysMaskVi(daysMask)}</AppText>
          </View>
        )}
      </View>
    </View>
  );
}
