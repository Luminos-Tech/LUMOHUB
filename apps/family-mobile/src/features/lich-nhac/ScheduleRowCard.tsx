import React from "react";
import { Pressable, Switch, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { LUMO_COLORS, LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";

interface ScheduleRowCardProps {
  item: ScheduleRead;
  voiceTitle?: string;
  busy: boolean;
  showDivider?: boolean;
  onToggle: (item: ScheduleRead) => void;
  onEdit: (item: ScheduleRead) => void;
  onDelete?: (id: number) => void;
}

export function ScheduleRowCard({
  item,
  voiceTitle,
  busy,
  showDivider = false,
  onToggle,
  onEdit,
}: ScheduleRowCardProps) {
  const subtitle = voiceTitle
    ? `Giọng: ${voiceTitle}`
    : item.tts_text
      ? "LUMO đọc tự động"
      : "Nhắc từ LUMO Hub";

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 60,
        paddingVertical: 10,
        borderTopWidth: showDivider ? 1 : 0,
        borderTopColor: LUMO_COLORS.border,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Chỉnh sửa ${item.title} lúc ${item.time_of_day}`}
        disabled={busy}
        onPress={() => onEdit(item)}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.75 : item.is_enabled ? 1 : 0.65,
        })}
      >
        <View
          style={{
            minWidth: 60,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: item.is_enabled ? LUMO_COLORS.accentSoft : LUMO_COLORS.surfaceElevated,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText
            variant="num"
            color={item.is_enabled ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}
          >
            {item.time_of_day}
          </AppText>
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" numberOfLines={1}>
            {item.title}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <AppText variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>
              {subtitle}
              {!item.is_enabled ? " · Tạm tắt" : ""}
            </AppText>
            <ChevronRight size={14} color={LUMO_COLORS.textSecondary} />
          </View>
        </View>
      </Pressable>

      <Switch
        value={item.is_enabled}
        disabled={busy}
        onValueChange={() => onToggle(item)}
        trackColor={{ false: LUMO_COLORS.border, true: LUMO_COLORS.accent }}
        thumbColor={LUMO_COLORS.surface}
        accessibilityLabel={`Bật hoặc tắt ${item.title}`}
      />
    </View>
  );
}
