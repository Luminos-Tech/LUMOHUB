import React from "react";
import { Platform, Pressable, Switch, View } from "react-native";
import { CalendarClock, ChevronRight, HandHeart, Mic, Moon, Pill, Sun, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleRead, type ScheduleType } from "@lumohub/family-shared";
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
  const typeVisual: Record<ScheduleType, { bg: string; icon: React.ReactNode }> = {
    morning_greeting: { bg: colors.warnSoft, icon: <Sun size={13} color={colors.warnInk} /> },
    medicine: { bg: colors.dangerSoft, icon: <Pill size={13} color={colors.dangerInk} /> },
    checkin_prompt: { bg: colors.safeSoft, icon: <HandHeart size={13} color={colors.safeInk} /> },
    evening_care: { bg: colors.accentSoft, icon: <Moon size={13} color={colors.accentInk} /> },
    custom: { bg: colors.accentSoft, icon: <CalendarClock size={13} color={colors.accentInk} /> },
  };
  const dot = typeVisual[item.schedule_type] ?? typeVisual.custom;
  const sourceLabel = item.voice_message_id
    ? `Giọng gia đình: ${voiceTitle ?? "Đã chọn"}`
    : item.tts_text || "Giọng đọc LUMO";

  return (
    <View style={{ flexDirection: "row", alignItems: "stretch", gap: 10 }}>
      <View style={{ width: 26, alignItems: "center", paddingTop: 14 }}>
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: dot.bg,
            alignItems: "center",
            justifyContent: "center",
            opacity: item.is_enabled ? 1 : 0.55,
          }}
        >
          {dot.icon}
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
          gap: 8,
          paddingVertical: 10,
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
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            opacity: item.is_enabled ? 1 : 0.6,
          }}
        >
          <View
            style={{
              minWidth: 56,
              paddingHorizontal: 8,
              paddingVertical: 6,
              borderRadius: LUMO_RADIUS.subcard,
              backgroundColor: item.is_enabled ? colors.accentSoft : colors.surfaceElevated,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <AppText variant="num" color={item.is_enabled ? colors.accentInk : colors.textSecondary}>
              {item.time_of_day}
            </AppText>
          </View>

          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="label" numberOfLines={2}>{item.title}</AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {formatDaysMaskVi(item.days_mask)}{!item.is_enabled ? " · Tạm tắt" : ""}
            </AppText>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 5 }}>
              {item.voice_message_id ? (
                <Mic size={13} color={colors.safeInk} style={{ marginTop: 2 }} />
              ) : (
                <Volume2 size={13} color={colors.accentInk} style={{ marginTop: 2 }} />
              )}
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={2} style={{ flex: 1, minWidth: 0 }}>
                {sourceLabel}
              </AppText>
            </View>
          </View>

          <ChevronRight size={15} color={colors.textMuted} style={{ flexShrink: 0 }} />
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
