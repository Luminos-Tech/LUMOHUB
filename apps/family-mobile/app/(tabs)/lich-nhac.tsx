import { selectNextSchedule } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import React, { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { CalendarClock, ChevronRight, Mic } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { NextScheduleHero } from "@/features/lich-nhac/NextScheduleHero";
import { QUICK_CHECKIN_PRESETS, QuickCheckinPresetsCard } from "@/features/lich-nhac/QuickCheckinPresetsCard";
import { ScheduleDayStrip, type SchedulePeriod } from "@/features/lich-nhac/ScheduleDayStrip";
import { ScheduleFormModal } from "@/features/lich-nhac/ScheduleFormModal";
import { ScheduleRowCard } from "@/features/lich-nhac/ScheduleRowCard";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

function periodOfTime(hhmm: string): "morning" | "afternoon" | "evening" {
  const hour = Number(hhmm.slice(0, 2));
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

export default function LichNhacScreen() {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const schedules = useFamilyStore((s) => s.schedules);
  const voices = useFamilyStore((s) => s.voices);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshSchedules = useFamilyStore((s) => s.refreshSchedules);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRead | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [presetBusy, setPresetBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBit, setSelectedBit] = useState<number | null>(null);
  const [period, setPeriod] = useState<SchedulePeriod>("all");

  const nowMs = useNowTick();
  const timezone = households.find((household) => household.id === activeHouseholdId)?.timezone ?? "Asia/Ho_Chi_Minh";
  const nextSchedule = useMemo(() => selectNextSchedule(schedules, timezone, nowMs), [schedules, timezone, nowMs]);

  const handleToggle = async (item: ScheduleRead) => {
    setBusyId(item.id);
    setActionError(null);
    try {
      await apiClient.patchSchedule(item.id, { is_enabled: !item.is_enabled });
      await refreshSchedules();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa cập nhật được lịch nhắc.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setActionError(null);
    try {
      await apiClient.deleteSchedule(id);
      await refreshSchedules();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa xóa được lịch nhắc.");
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickPreset = async (preset: (typeof QUICK_CHECKIN_PRESETS)[number]) => {
    if (activeHouseholdId === null || presetBusy) return;
    setPresetBusy(true);
    setActionError(null);
    const existing = schedules.find((s) => s.schedule_type === "checkin_prompt" && s.time_of_day === preset.hhmm);
    try {
      if (existing) {
        await apiClient.patchSchedule(existing.id, { is_enabled: !existing.is_enabled });
      } else {
        await apiClient.createSchedule(activeHouseholdId, {
          schedule_type: "checkin_prompt",
          title: preset.title,
          time_of_day: preset.hhmm,
          days_mask: 127,
          tts_text: "Ba mẹ ơi, bấm nút giữa trên LUMO Hub để con cháu biết nhà mình bình an nhé.",
          is_enabled: true,
        });
      }
      await refreshSchedules();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa bật được nhắc điểm danh.");
    } finally {
      setPresetBusy(false);
    }
  };

  const voiceTitleById = new Map(voices.map((v) => [v.id, v.title]));
  const enabledCount = schedules.filter((s) => s.is_enabled).length;
  const sections: { key: "morning" | "afternoon" | "evening"; title: string }[] = [
    { key: "morning", title: "Sáng" },
    { key: "afternoon", title: "Trưa · Chiều" },
    { key: "evening", title: "Tối" },
  ];

  const dayFiltered =
    selectedBit === null
      ? schedules
      : schedules.filter((s) => (s.days_mask & selectedBit) !== 0);

  const periodCounts: Record<SchedulePeriod, number> = {
    all: dayFiltered.length,
    morning: dayFiltered.filter((s) => periodOfTime(s.time_of_day) === "morning").length,
    afternoon: dayFiltered.filter((s) => periodOfTime(s.time_of_day) === "afternoon").length,
    evening: dayFiltered.filter((s) => periodOfTime(s.time_of_day) === "evening").length,
  };

  const visibleSections = sections.filter((sec) => period === "all" || sec.key === period);
  const hasVisibleRows = visibleSections.some((sec) =>
    dayFiltered.some((s) => periodOfTime(s.time_of_day) === sec.key)
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar title="Lịch nhắc" />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 10 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await refreshSchedules();
              } finally {
                setRefreshing(false);
              }
            }}
            tintColor={colors.accentInk}
          />
        }
      >
        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={3} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<CalendarClock size={26} color={colors.accentInk} />}
            title="Chưa có ngôi nhà"
            description="Tạo nhà hoặc nhập mã mời tại mục Bình An."
            ctaLabel="Về Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 10 }}>
            <NextScheduleHero
              nextSchedule={nextSchedule}
              enabledCount={enabledCount}
              totalCount={schedules.length}
              voiceTitle={nextSchedule?.voice_message_id ? voiceTitleById.get(nextSchedule.voice_message_id) ?? null : null}
              onAdd={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            />

            <ScheduleDayStrip
              schedules={schedules}
              timezone={timezone}
              selectedBit={selectedBit}
              onSelectBit={setSelectedBit}
              period={period}
              onChangePeriod={setPeriod}
              periodCounts={periodCounts}
            />

            {actionError ? (
              <SurfaceCard tone="danger" style={{ padding: 12 }}>
                <AppText variant="label" color={colors.dangerInk}>{actionError}</AppText>
              </SurfaceCard>
            ) : null}

            {schedules.length === 0 ? (
              <EmptyStateCard
                icon={<CalendarClock size={26} color={colors.accentInk} />}
                title="Chưa có lịch nhắc"
                description="Tạo lịch uống thuốc hoặc chào sáng để Hub tự phát đúng giờ."
                ctaLabel="Thêm lịch đầu tiên"
                onAction={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
              />
            ) : !hasVisibleRows ? (
              <EmptyStateCard
                icon={<CalendarClock size={24} color={colors.accentInk} />}
                title="Không có lịch ở mục đã chọn"
                description="Thử chọn ngày khác hoặc hiện tất cả lịch nhắc."
                ctaLabel="Hiện tất cả"
                onAction={() => {
                  setSelectedBit(null);
                  setPeriod("all");
                }}
              />
            ) : (
              visibleSections.map((sec) => {
                const items = dayFiltered
                  .filter((s) => periodOfTime(s.time_of_day) === sec.key)
                  .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
                if (items.length === 0) return null;
                return (
                  <SurfaceCard key={sec.key} style={{ paddingHorizontal: 13, paddingVertical: 10, gap: 2 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingBottom: 4 }}>
                      <AppText variant="caption" color={colors.textMuted} style={{ fontFamily: "BeVietnamPro_700Bold", flexShrink: 1 }}>
                        {sec.title.toUpperCase()}
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"], flexShrink: 0 }}>
                        {items.length} mục
                      </AppText>
                    </View>
                    {items.map((item, idx) => (
                      <ScheduleRowCard
                        key={item.id}
                        item={item}
                        voiceTitle={item.voice_message_id ? voiceTitleById.get(item.voice_message_id) : undefined}
                        busy={busyId === item.id}
                        showDivider={idx > 0}
                        showBottomRail={idx < items.length - 1}
                        onToggle={(target) => void handleToggle(target)}
                        onEdit={(target) => {
                          setEditing(target);
                          setModalOpen(true);
                        }}
                      />
                    ))}
                  </SurfaceCard>
                );
              })
            )}

            <QuickCheckinPresetsCard
              schedules={schedules}
              busy={presetBusy}
              onSelectPreset={(preset) => void handleQuickPreset(preset)}
            />

            <SurfaceCard style={{ padding: 11 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/(tabs)/loi-nhan")}
                style={{ minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}
              >
                <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Mic size={16} color={colors.warmInk} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="label" numberOfLines={1}>Giọng con cháu</AppText>
                    <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                      {voices.length > 0 ? `${voices.length}/4 bản thu sẵn sàng` : "Thu tại mục Lời nhắn"}
                    </AppText>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} style={{ flexShrink: 0 }} />
              </Pressable>
            </SurfaceCard>
          </View>
        )}
      </ScrollView>

      {activeHouseholdId !== null ? (
        <ScheduleFormModal
          visible={modalOpen}
          householdId={activeHouseholdId}
          voices={voices}
          editingSchedule={editing}
          onClose={() => setModalOpen(false)}
          onSaved={refreshSchedules}
          onDelete={handleDelete}
        />
      ) : null}
    </SafeAreaView>
  );
}
