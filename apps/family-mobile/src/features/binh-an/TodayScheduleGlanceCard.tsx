import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarClock, Check, ChevronRight } from "lucide-react-native";
import {
  formatLocalDateIso,
  LUMO_RADIUS,
  scheduleAppliesOnDate,
  type ScheduleRead,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface TodayScheduleGlanceCardProps {
  schedules: ScheduleRead[];
  timezone: string;
  onToggleComplete: (item: ScheduleRead, targetCompletedDate: string | null) => Promise<void>;
}

export function TodayScheduleGlanceCard({
  schedules,
  timezone,
  onToggleComplete,
}: TodayScheduleGlanceCardProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const [busyId, setBusyId] = useState<number | null>(null);

  const { todayIso, items, doneCount, nextId } = useMemo(() => {
    const now = new Date();
    const dateIso = formatLocalDateIso(now, timezone);
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const hh = parts.find((p) => p.type === "hour")?.value ?? "00";
    const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
    const nowHHMM = `${hh}:${mm}`;

    const todayList = schedules
      .filter((s) => scheduleAppliesOnDate(s, dateIso))
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
    const pending = todayList.filter((s) => s.completed_date !== dateIso);
    const next = pending.find((s) => s.time_of_day >= nowHHMM) ?? pending[0] ?? null;

    return {
      todayIso: dateIso,
      items: todayList,
      doneCount: todayList.length - pending.length,
      nextId: next?.id ?? null,
    };
  }, [schedules, timezone]);

  const handleCheck = async (item: ScheduleRead, isDone: boolean) => {
    if (busyId !== null) return;
    setBusyId(item.id);
    try {
      await onToggleComplete(item, isDone ? null : todayIso);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 7 }}>
          <CalendarClock size={16} color={colors.plumInk} />
          <AppText variant="h2" numberOfLines={1}>Lịch nhắc hôm nay</AppText>
          {items.length > 0 ? (
            <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"] }}>
              {`${doneCount}/${items.length}`}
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

      {items.length === 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingTop: 2 }}>
          <AppText variant="secondary" style={{ flex: 1, minWidth: 0 }}>
            Chưa có lịch nhắc hôm nay.
          </AppText>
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
          {items.map((item, idx) => {
            const isDone = item.completed_date === todayIso;
            const isNext = !isDone && item.id === nextId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isDone }}
                disabled={busyId === item.id}
                onPress={() => void handleCheck(item, isDone)}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: colors.border,
                  opacity: busyId === item.id ? 0.6 : 1,
                }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    marginTop: 1,
                    borderRadius: 6,
                    borderWidth: 1.5,
                    borderColor: isDone ? colors.safe : colors.borderStrong,
                    backgroundColor: isDone ? colors.safe : colors.surface,
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {isDone ? <Check size={13} color={colors.onAccent} strokeWidth={2.5} /> : null}
                </View>

                <AppText
                  variant="label"
                  color={isDone ? colors.textMuted : colors.text}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    textDecorationLine: isDone ? "line-through" : "none",
                  }}
                >
                  {item.title}
                </AppText>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0, paddingTop: 1 }}>
                  {isNext ? (
                    <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, paddingHorizontal: 7, paddingVertical: 2 }}>
                      <AppText variant="caption" color={colors.warmInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }}>
                        Sắp tới
                      </AppText>
                    </View>
                  ) : null}
                  <AppText
                    variant="num"
                    color={isDone ? colors.textMuted : isNext ? colors.accentInk : colors.textSecondary}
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
