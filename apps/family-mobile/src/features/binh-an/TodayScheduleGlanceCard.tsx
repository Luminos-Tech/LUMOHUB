import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarClock, ChevronRight } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface TodayScheduleGlanceCardProps {
  schedules: ScheduleRead[];
}

export function TodayScheduleGlanceCard({ schedules }: TodayScheduleGlanceCardProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();

  const { enabledCount, upcoming, nextId } = useMemo(() => {
    const active = [...schedules]
      .filter((s) => s.is_enabled)
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const next = active.find((s) => s.time_of_day >= nowHHMM) ?? active[0] ?? null;
    return { enabledCount: active.length, upcoming: active.slice(0, 3), nextId: next?.id ?? null };
  }, [schedules]);

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 32, height: 32, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.plumSoft, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <CalendarClock size={16} color={colors.plumInk} />
          </View>
          <AppText variant="h2" numberOfLines={1} style={{ flexShrink: 1 }}>
            Lịch nhắc ({enabledCount})
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => router.push("/(tabs)/lich-nhac")}
          style={{ minHeight: 38, flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 0 }}
        >
          <AppText variant="label" color={colors.plumInk} style={{ fontSize: 13 }}>Quản lý</AppText>
          <ChevronRight size={15} color={colors.plumInk} />
        </Pressable>
      </View>

      {upcoming.length === 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingTop: 2 }}>
          <AppText variant="secondary" style={{ flex: 1, minWidth: 0 }}>
            Chưa có lịch nhắc đang bật hôm nay.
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
          {upcoming.map((item, idx) => {
            const isNext = item.id === nextId;
            return (
              <View
                key={item.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingVertical: 8,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: colors.border,
                }}
              >
                <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: isNext ? colors.plumSoft : colors.bgMuted, paddingHorizontal: 10, paddingVertical: 5, flexShrink: 0 }}>
                  <AppText variant="num" color={isNext ? colors.plumInk : colors.textSecondary}>{item.time_of_day}</AppText>
                </View>
                <AppText variant="label" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{item.title}</AppText>
                {isNext ? (
                  <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, paddingHorizontal: 8, paddingVertical: 3, flexShrink: 0 }}>
                    <AppText variant="caption" color={colors.warmInk} style={{ fontFamily: "BeVietnamPro_700Bold", fontSize: 11 }}>
                      Sắp tới
                    </AppText>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </SurfaceCard>
  );
}
