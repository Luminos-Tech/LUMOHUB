import React from "react";
import { Pressable, View } from "react-native";
import { Check, Mic, Plus, Power, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, scheduleAppliesOnDate, type ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDaysMaskVi, formatShortDate } from "@/lib/format";

interface DayChecklistCardProps {
  selectedDateIso: string;
  todayIso: string;
  schedules: ScheduleRead[];
  voiceTitleById: Map<number, string>;
  busyId: number | null;
  onAdd: () => void;
  onEdit: (item: ScheduleRead) => void;
  onToggleComplete: (item: ScheduleRead, targetDate: string | null) => Promise<void>;
  onToggleEnable: (item: ScheduleRead) => Promise<void>;
}

export function DayChecklistCard({
  selectedDateIso,
  todayIso,
  schedules,
  voiceTitleById,
  busyId,
  onAdd,
  onEdit,
  onToggleComplete,
  onToggleEnable,
}: DayChecklistCardProps) {
  const { colors } = useLumoTheme();

  const dayItems = schedules
    .filter((s) => scheduleAppliesOnDate(s, selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  const disabledItems = schedules
    .filter((s) => !s.is_enabled && (!s.scheduled_date || s.scheduled_date === selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  const headerTitle =
    selectedDateIso === todayIso
      ? "Lịch nhắc hôm nay"
      : `Lịch ngày ${formatShortDate(selectedDateIso)}`;

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 6 }}>
          <AppText variant="h2" numberOfLines={1}>{headerTitle}</AppText>
          <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"] }}>
            {`(${dayItems.length})`}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thêm lịch nhắc mới"
          onPress={onAdd}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.accentSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Plus size={18} color={colors.accentInk} strokeWidth={2.5} />
        </Pressable>
      </View>

      {dayItems.length === 0 ? (
        <View style={{ alignItems: "center", gap: 10, paddingVertical: 16 }}>
          <AppText variant="secondary">Chưa có lịch nhắc nào trong ngày này.</AppText>
          <TouchButton size="sm" variant="secondary" icon={<Plus size={15} color={colors.accentInk} />} onPress={onAdd}>
            Thêm lịch
          </TouchButton>
        </View>
      ) : (
        <View>
          {dayItems.map((item, idx) => {
            const isDone = item.completed_date === selectedDateIso;
            const voiceTitle = item.voice_message_id ? voiceTitleById.get(item.voice_message_id) : null;
            const cadenceText = item.scheduled_date
              ? `Ngày ${formatShortDate(item.scheduled_date)}`
              : formatDaysMaskVi(item.days_mask);
            return (
              <View
                key={item.id}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: colors.border,
                }}
              >
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isDone }}
                  hitSlop={6}
                  disabled={busyId === item.id}
                  onPress={() => void onToggleComplete(item, isDone ? null : selectedDateIso)}
                  style={{ paddingTop: 2, opacity: busyId === item.id ? 0.5 : 1 }}
                >
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      borderWidth: 1.5,
                      borderColor: isDone ? colors.safe : colors.borderStrong,
                      backgroundColor: isDone ? colors.safe : colors.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {isDone ? <Check size={13} color={colors.onAccent} strokeWidth={2.5} /> : null}
                  </View>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => onEdit(item)}
                  style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <AppText
                      variant="label"
                      color={isDone ? colors.textMuted : colors.text}
                      style={{ textDecorationLine: isDone ? "line-through" : "none" }}
                    >
                      {item.title}
                    </AppText>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 11 }}>
                        {cadenceText}
                      </AppText>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                        {item.voice_message_id ? <Mic size={11} color={colors.safeInk} /> : <Volume2 size={11} color={colors.accentInk} />}
                        <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ fontSize: 11 }}>
                          {voiceTitle ?? "Giọng LUMO"}
                        </AppText>
                      </View>
                    </View>
                  </View>

                  <AppText variant="num" color={isDone ? colors.textMuted : colors.accentInk} style={{ fontSize: 13, paddingTop: 1 }}>
                    {item.time_of_day}
                  </AppText>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {disabledItems.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 6 }}>
          <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 11, textTransform: "uppercase" }}>
            {`Đang tạm tắt (${disabledItems.length})`}
          </AppText>
          {disabledItems.map((item) => (
            <View key={item.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingVertical: 4 }}>
              <Pressable onPress={() => onEdit(item)} style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                  {`${item.time_of_day} · ${item.title}`}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busyId === item.id}
                onPress={() => void onToggleEnable(item)}
                style={{ minHeight: 28, paddingHorizontal: 10, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted, flexDirection: "row", alignItems: "center", gap: 4 }}
              >
                <Power size={12} color={colors.accentInk} />
                <AppText variant="caption" color={colors.accentInk} style={{ fontSize: 11 }}>Bật</AppText>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </SurfaceCard>
  );
}
