import React from "react";
import { Platform, Pressable, Switch, View } from "react-native";
import type { ScheduleRead, ScheduleType } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDaysMaskVi } from "@/lib/format";

interface ScheduleRowCardProps {
  item: ScheduleRead;
  voiceTitle?: string;
  busy: boolean;
  showDivider?: boolean;
  onToggle: (item: ScheduleRead) => void;
  onEdit: (item: ScheduleRead) => void;
}

export function ScheduleRowCard({
  item,
  voiceTitle,
  busy,
  showDivider = false,
  onToggle,
  onEdit,
}: ScheduleRowCardProps) {
  const { colors } = useLumoTheme();
  const barColors: Record<ScheduleType, string> = {
    morning_greeting: colors.warm,
    medicine: colors.danger,
    checkin_prompt: colors.safe,
    evening_care: colors.plum,
    custom: colors.accent,
  };
  const barColor = barColors[item.schedule_type] ?? barColors.custom;
  const sourceLabel = item.voice_message_id
    ? (voiceTitle ?? "Bản thu")
    : item.tts_text || "Giọng LUMO";

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 9,
        borderTopWidth: showDivider ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Chỉnh sửa ${item.title} lúc ${item.time_of_day}`}
        disabled={busy}
        onPress={() => onEdit(item)}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 38,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          opacity: item.is_enabled ? 1 : 0.55,
        }}
      >
        <AppText
          variant="num"
          color={item.is_enabled ? colors.text : colors.textMuted}
          style={{ minWidth: 44, fontSize: 14, flexShrink: 0 }}
        >
          {item.time_of_day}
        </AppText>

        <View
          style={{
            width: 3,
            alignSelf: "stretch",
            minHeight: 32,
            borderRadius: 2,
            backgroundColor: barColor,
          }}
        />

        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <AppText variant="label" numberOfLines={1}>{item.title}</AppText>
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
            {`${formatDaysMaskVi(item.days_mask)} · ${sourceLabel}`}
          </AppText>
        </View>
      </Pressable>

      <Switch
        value={item.is_enabled}
        disabled={busy}
        onValueChange={() => onToggle(item)}
        trackColor={{ false: colors.bgMuted, true: colors.accent }}
        ios_backgroundColor={colors.bgMuted}
        thumbColor={Platform.OS === "android" ? colors.onAccent : undefined}
        accessibilityLabel={`Bật hoặc tắt ${item.title}`}
      />
    </View>
  );
}
