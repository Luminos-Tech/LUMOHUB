import React from "react";
import { Platform, Pressable, Switch, View } from "react-native";
import { CalendarClock, ChevronRight, HandHeart, Mic, Moon, Pill, Sun, Volume2 } from "lucide-react-native";
import type { ScheduleRead, ScheduleType } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDaysMaskVi } from "@/lib/format";

interface ScheduleRowCardProps {
  item: ScheduleRead;
  voiceTitle?: string;
  busy: boolean;
  showDivider?: boolean;
  showBottomRail?: boolean;
  onToggle: (item: ScheduleRead) => void;
  onEdit: (item: ScheduleRead) => void;
}

export function ScheduleRowCard({
  item,
  voiceTitle,
  busy,
  showDivider = false,
  showBottomRail = false,
  onToggle,
  onEdit,
}: ScheduleRowCardProps) {
  const { colors } = useLumoTheme();
  const typeIcon: Record<ScheduleType, React.ReactNode> = {
    morning_greeting: <Sun size={14} color={colors.warmInk} />,
    medicine: <Pill size={14} color={colors.dangerInk} />,
    checkin_prompt: <HandHeart size={14} color={colors.safeInk} />,
    evening_care: <Moon size={14} color={colors.plumInk} />,
    custom: <CalendarClock size={14} color={colors.accentInk} />,
  };
  const iconNode = typeIcon[item.schedule_type] ?? typeIcon.custom;
  const sourceLabel = item.voice_message_id
    ? (voiceTitle ?? "Lời nhắn gia đình")
    : item.tts_text || "Giọng LUMO";

  return (
    <View style={{ flexDirection: "row", alignItems: "stretch", gap: 8 }}>
      <View style={{ width: 22, alignItems: "center", paddingTop: 12 }}>
        <View
          style={{
            width: 20,
            height: 20,
            backgroundColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
            opacity: item.is_enabled ? 1 : 0.5,
          }}
        >
          {iconNode}
        </View>
        {showBottomRail ? (
          <View style={{ width: 2, flex: 1, marginTop: 4, backgroundColor: colors.border }} />
        ) : null}
      </View>

      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingVertical: 8,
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
            minHeight: 40,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            opacity: item.is_enabled ? 1 : 0.6,
          }}
        >
          <AppText
            variant="num"
            color={item.is_enabled ? colors.accentInk : colors.textSecondary}
            style={{ minWidth: 46, flexShrink: 0 }}
          >
            {item.time_of_day}
          </AppText>

          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <AppText variant="label" numberOfLines={1}>{item.title}</AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {formatDaysMaskVi(item.days_mask)}{!item.is_enabled ? " · Tạm tắt" : ""}
            </AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {item.voice_message_id ? (
                <Mic size={12} color={colors.safeInk} />
              ) : (
                <Volume2 size={12} color={colors.accentInk} />
              )}
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                {sourceLabel}
              </AppText>
            </View>
          </View>

          <ChevronRight size={14} color={colors.textMuted} style={{ flexShrink: 0 }} />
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
    </View>
  );
}
