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
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 7 }}>
          <CalendarClock size={16} color={colors.plumInk} />
          <AppText variant="h2" numberOfLines={1}>Lịch nhắc</AppText>
          <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"] }}>
            {enabledCount}
          </AppText>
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
                <AppText
                  variant="num"
                  color={isNext ? colors.accentInk : colors.textSecondary}
                  style={{ minWidth: 44, fontSize: 13.5, flexShrink: 0 }}
                >
                  {item.time_of_day}
                </AppText>
                <AppText variant="label" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{item.title}</AppText>
                {isNext ? (
                  <AppText variant="caption" color={colors.warmInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11, flexShrink: 0 }}>
                    Sắp tới
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </SurfaceCard>
  );
}

