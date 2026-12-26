import React from "react";
import { Pressable, View } from "react-native";
import { Cake, CheckCircle2, CircleDashed, Clock, Mic, Plus, Power, Volume2 } from "lucide-react-native";
import {
  formatLocalTimeHHMM,
  getHubScheduleStatus,
  getTurningAge,
  isBirthdayOnDate,
  LUMO_RADIUS,
  scheduleAppliesOnDate,
  type ElderRead,
  type ScheduleRead,
  formatDaysMaskVi,
  formatShortDate,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface DayChecklistCardProps {
  selectedDateIso: string;
  todayIso: string;
  timezone: string;
  schedules: ScheduleRead[];
  elders: ElderRead[];
  voiceTitleById: Map<number, string>;
  busyId: number | null;
  onAdd: () => void;
  onEdit: (item: ScheduleRead) => void;
  onCreateBirthdayWish: (elder: ElderRead) => void;
  onToggleEnable: (item: ScheduleRead) => Promise<void>;
}

export function DayChecklistCard({
  selectedDateIso,
  todayIso,
  timezone,
  schedules,
  elders,
  voiceTitleById,
  busyId,
  onAdd,
  onEdit,
  onCreateBirthdayWish,
  onToggleEnable,
}: DayChecklistCardProps) {
  const { colors } = useLumoTheme();
  const nowHHMM = formatLocalTimeHHMM(Date.now(), timezone);

  const dayItems = schedules
    .filter((s) => scheduleAppliesOnDate(s, selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  const birthdays = elders.filter((el) => isBirthdayOnDate(el.birth_date, selectedDateIso));
  const disabledItems = schedules
    .filter((s) => !s.is_enabled && (!s.scheduled_date || s.scheduled_date === selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  let firstUpcomingId: number | null = null;
  if (selectedDateIso === todayIso) {
    for (const item of dayItems) {
      if (getHubScheduleStatus(item, selectedDateIso, todayIso, nowHHMM, timezone) === "upcoming") {
        firstUpcomingId = item.id;
        break;
      }
    }
  }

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
            {`(${dayItems.length + birthdays.length})`}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thêm lịch nhắc mới"
          hitSlop={6}
          onPress={onAdd}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: colors.accentSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Plus size={18} color={colors.accentInk} strokeWidth={2.5} />
        </Pressable>
      </View>

      {dayItems.length === 0 && birthdays.length === 0 ? (
        <View style={{ alignItems: "center", gap: 10, paddingVertical: 16 }}>
          <AppText variant="secondary">Chưa có lịch nhắc nào trong ngày này.</AppText>
          <TouchButton size="sm" variant="secondary" icon={<Plus size={15} color={colors.accentInk} />} onPress={onAdd}>
            Thêm lịch
          </TouchButton>
        </View>
      ) : (
        <View>
          {birthdays.map((el, idx) => {
            const age = getTurningAge(el.birth_date, selectedDateIso);
            const hasWish = dayItems.some(
              (s) =>
                s.schedule_type === "birthday" ||
                s.title.toLowerCase().includes(el.display_name.trim().toLowerCase())
            );
            return (
              <View
                key={`bday-${el.id}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: colors.border,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <View style={{ paddingTop: 2 }}>
                    <Cake size={16} color={colors.warmInk} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <AppText variant="label">
                      {`Sinh nhật ${el.display_name}${age ? ` (${age} tuổi)` : ""}`}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 11 }}>
                      Báo về điện thoại lúc 08:00
                    </AppText>
                  </View>
                </View>
                {hasWish ? (
                  <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.safeSoft, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <AppText variant="caption" color={colors.safeInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }}>
                      Đã đặt lời chúc
                    </AppText>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onCreateBirthdayWish(el)}
                    style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, paddingHorizontal: 10, paddingVertical: 5 }}
                  >
                    <AppText variant="caption" color={colors.warmInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11.5 }}>
                      Chúc qua Hub
                    </AppText>
                  </Pressable>
                )}
              </View>
            );
          })}

          {dayItems.map((item, idx) => {
            const status = getHubScheduleStatus(item, selectedDateIso, todayIso, nowHHMM, timezone);
            const isNext = status === "upcoming" && item.id === firstUpcomingId;
            const voiceTitle = item.voice_message_id ? voiceTitleById.get(item.voice_message_id) : null;
            const cadenceText = item.scheduled_date
              ? `Ngày ${formatShortDate(item.scheduled_date)}`
              : formatDaysMaskVi(item.days_mask);
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => onEdit(item)}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: birthdays.length > 0 || idx > 0 ? 1 : 0,
                  borderTopColor: colors.border,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <View style={{ paddingTop: 2 }}>
                    {status === "done" ? (
                      <CheckCircle2 size={16} color={colors.safeInk} />
                    ) : status === "missed" ? (
                      <CircleDashed size={16} color={colors.textMuted} />
                    ) : (
                      <Clock size={16} color={isNext ? colors.warmInk : colors.textMuted} />
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <AppText variant="label" color={colors.text}>{item.title}</AppText>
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
                </View>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0, paddingTop: 1 }}>
                  {status === "done" ? (
                    <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.safeSoft, paddingHorizontal: 7, paddingVertical: 2 }}>
                      <AppText variant="caption" color={colors.safeInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }}>
                        Đã phát
                      </AppText>
                    </View>
                  ) : isNext ? (
                    <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, paddingHorizontal: 7, paddingVertical: 2 }}>
                      <AppText variant="caption" color={colors.warmInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }}>
                        Sắp tới
                      </AppText>
                    </View>
                  ) : status === "missed" ? (
                    <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 11 }}>
                      Chưa phát
                    </AppText>
                  ) : null}
                  <AppText variant="num" color={status === "missed" ? colors.textMuted : colors.accentInk} style={{ fontSize: 13 }}>
                    {item.time_of_day}
                  </AppText>
                </View>
              </Pressable>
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
                hitSlop={8}
                disabled={busyId === item.id}
                onPress={() => void onToggleEnable(item)}
                style={{ minHeight: 36, paddingHorizontal: 10, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted, flexDirection: "row", alignItems: "center", gap: 4 }}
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
