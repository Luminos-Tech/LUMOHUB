import React, { useMemo } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarClock, ChevronRight } from "lucide-react-native";
import { LUMO_COLORS, LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";

interface TodayScheduleGlanceCardProps {
  schedules: ScheduleRead[];
}

export function TodayScheduleGlanceCard({ schedules }: TodayScheduleGlanceCardProps) {
  const router = useRouter();

  const { enabledCount, upcoming, nextId } = useMemo(() => {
    const active = [...schedules]
      .filter((s) => s.is_enabled)
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const next = active.find((s) => s.time_of_day >= nowHHMM) ?? active[0] ?? null;
    return {
      enabledCount: active.length,
      upcoming: active.slice(0, 3),
      nextId: next?.id ?? null,
    };
  }, [schedules]);

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <CalendarClock size={18} color={LUMO_COLORS.accent} />
          <AppText variant="h2">Lịch nhắc hôm nay ({enabledCount})</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/(tabs)/lich-nhac")}
          style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 2 }}
        >
          <AppText variant="label" color={LUMO_COLORS.accent}>
            Quản lý
          </AppText>
          <ChevronRight size={16} color={LUMO_COLORS.accent} />
        </Pressable>
      </View>

      {upcoming.length === 0 ? (
        <SurfaceCard elevated>
          <AppText variant="secondary">
            Chưa có lịch nhắc nào đang bật. Chạm Quản lý để thêm lịch nhắc uống thuốc.
          </AppText>
        </SurfaceCard>
      ) : (
        <View style={{ gap: 8 }}>
          {upcoming.map((item) => {
            const isNext = item.id === nextId;
            return (
              <View
                key={item.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <View
                  style={{
                    borderRadius: LUMO_RADIUS.button,
                    backgroundColor: isNext ? LUMO_COLORS.accentSoft : LUMO_COLORS.bgMuted,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                  }}
                >
                  <AppText
                    variant="num"
                    color={isNext ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}
                  >
                    {item.time_of_day}
                  </AppText>
                </View>
                <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                  {item.title}
                </AppText>
                {isNext ? (
                  <AppText variant="caption" color={LUMO_COLORS.accent}>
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
