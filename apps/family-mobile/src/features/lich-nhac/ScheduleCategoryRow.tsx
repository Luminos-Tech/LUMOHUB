import React from "react";
import { Pressable, View } from "react-native";
import { Tag } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleType } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

interface ScheduleCategoryRowProps {
  scheduleType: ScheduleType;
  disabled: boolean;
  onSelect: (value: ScheduleType, defaultTitle: string) => void;
}

export function ScheduleCategoryRow({
  scheduleType,
  disabled,
  onSelect,
}: ScheduleCategoryRowProps) {
  const { colors } = useLumoTheme();
  const options: { value: ScheduleType; label: string; dotColor: string; defaultTitle: string }[] = [
    { value: "morning_greeting", label: "Chào sáng", dotColor: colors.warm, defaultTitle: "Chào buổi sáng ba mẹ" },
    { value: "medicine", label: "Thuốc", dotColor: colors.danger, defaultTitle: "Nhắc ba mẹ uống thuốc" },
    { value: "checkin_prompt", label: "Điểm danh", dotColor: colors.safe, defaultTitle: "Nhắc điểm danh hằng ngày" },
    { value: "evening_care", label: "Buổi tối", dotColor: colors.plum, defaultTitle: "Lời hỏi thăm buổi tối" },
    { value: "birthday", label: "Sinh nhật", dotColor: colors.warm, defaultTitle: "Chúc mừng sinh nhật ba mẹ" },
    { value: "custom", label: "Khác", dotColor: colors.accent, defaultTitle: "Lịch nhắc chăm sóc" },
  ];

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        opacity: disabled ? 0.65 : 1,
      }}
    >
      <View style={{ paddingTop: 8 }}>
        <Tag size={16} color={colors.textMuted} />
      </View>
      <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {options.map((opt) => {
          const active = scheduleType === opt.value;
          return (
            <Pressable
              key={opt.value}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled }}
              onPress={() => onSelect(opt.value, opt.defaultTitle)}
              style={{
                minHeight: 32,
                borderRadius: LUMO_RADIUS.pill,
                backgroundColor: active ? colors.accentSoft : colors.bgMuted,
                paddingHorizontal: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: opt.dotColor }} />
              <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary}>
                {opt.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
