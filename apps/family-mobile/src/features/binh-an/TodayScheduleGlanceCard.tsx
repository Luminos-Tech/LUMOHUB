import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Cake, CalendarClock, CheckCircle2, ChevronRight, CircleDashed, Clock } from "lucide-react-native";
import {
  formatLocalDateIso,
  formatLocalTimeHHMM,
  getHubScheduleStatus,
  getTurningAge,
  isBirthdayOnDate,
  LUMO_RADIUS,
  scheduleAppliesOnDate,
  type ElderRead,
  type ScheduleRead,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { useNowTick } from "@/hooks/useNowTick";

interface TodayScheduleGlanceCardProps {
  schedules: ScheduleRead[];
  elders?: ElderRead[];
  timezone: string;
}

export function TodayScheduleGlanceCard({
  schedules,
  elders = [],
  timezone,
}: TodayScheduleGlanceCardProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const nowMs = useNowTick();

  const { todayIso, items, doneCount, nextId, birthdays } = useMemo(() => {
    const dateIso = formatLocalDateIso(nowMs, timezone);
    const nowHHMM = formatLocalTimeHHMM(nowMs, timezone);
    const todayList = schedules
      .filter((s) => scheduleAppliesOnDate(s, dateIso))
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

    let done = 0;
    let firstUpcomingId: number | null = null;
    for (const item of todayList) {
      const status = getHubScheduleStatus(item, dateIso, dateIso, nowHHMM, timezone);
      if (status === "done") done += 1;
      else if (status === "upcoming" && firstUpcomingId === null) firstUpcomingId = item.id;
    }

    const bdays = elders.filter((el) => isBirthdayOnDate(el.birth_date, dateIso));
    return { todayIso: dateIso, items: todayList, doneCount: done, nextId: firstUpcomingId, birthdays: bdays };
  }, [schedules, elders, timezone, nowMs]);

  const nowHHMM = formatLocalTimeHHMM(nowMs, timezone);

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 7 }}>
          <CalendarClock size={16} color={colors.plumInk} />
          <AppText variant="h2" numberOfLines={1}>Lịch nhắc hôm nay</AppText>
          {items.length > 0 ? (
            <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"], flexShrink: 0 }}>
              {`${doneCount}/${items.length} đã phát`}
            </AppText>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quản lý lịch nhắc"
          hitSlop={8}
          onPress={() => router.push("/(tabs)/lich-nhac")}
          style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
        >
          <ChevronRight size={18} color={colors.textMuted} />
        </Pressable>
      </View>

      {items.length === 0 && birthdays.length === 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingTop: 2 }}>
          <AppText variant="secondary" style={{ flex: 1, minWidth: 0 }}>Chưa có lịch nhắc hôm nay.</AppText>
          <TouchButton
            variant="secondary"
            size="sm"
            style={{ backgroundColor: colors.accentSoft, flexShrink: 0 }}
            onPress={() => router.push("/(tabs)/lich-nhac")}
          >
            <AppText variant="label" color={colors.accentInk} style={{ fontSize: 13 }}>Thêm lịch</AppText>
          </TouchButton>
        </View>
      ) : (
        <View>
          {birthdays.map((el, idx) => {
            const age = getTurningAge(el.birth_date, todayIso);
            return (
              <Pressable
                key={`bday-${el.id}`}
                accessibilityRole="button"
                onPress={() => router.push("/(tabs)/lich-nhac")}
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
                <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Cake size={16} color={colors.warmInk} />
                  <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                    {`Sinh nhật ${el.display_name}${age ? ` (${age} tuổi)` : ""}`}
                  </AppText>
                </View>
                <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <AppText variant="caption" color={colors.warmInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }}>
                    Hôm nay
                  </AppText>
                </View>
              </Pressable>
            );
          })}

          {items.map((item, idx) => {
            const status = getHubScheduleStatus(item, todayIso, todayIso, nowHHMM, timezone);
            const isNext = status === "upcoming" && item.id === nextId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => router.push("/(tabs)/lich-nhac")}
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
                    ) : status === "upcoming" ? (
                      <Clock size={16} color={isNext ? colors.warmInk : colors.textMuted} />
                    ) : (
                      <CircleDashed size={16} color={colors.textMuted} />
                    )}
                  </View>
                  <AppText variant="label" color={colors.text} style={{ flex: 1, minWidth: 0 }}>
                    {item.title}
                  </AppText>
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
                  <AppText
                    variant="num"
                    color={status === "missed" ? colors.textMuted : isNext ? colors.accentInk : colors.textSecondary}
                    style={{ fontSize: 13 }}
                  >
                    {item.time_of_day}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </SurfaceCard>
  );
}
