import { selectNextSchedule, type ScheduleRead } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import React, { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { CalendarClock, CalendarDays, List } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { getZoneClockMeta } from "@/features/lich-nhac/calendar-clock";
import { NextScheduleHero } from "@/features/lich-nhac/NextScheduleHero";
import { ScheduleDayGrid } from "@/features/lich-nhac/ScheduleDayGrid";
import { ScheduleDayStrip } from "@/features/lich-nhac/ScheduleDayStrip";
import { ScheduleFormModal } from "@/features/lich-nhac/ScheduleFormModal";
import { ScheduleRowCard } from "@/features/lich-nhac/ScheduleRowCard";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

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
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRead | null>(null);
  const [quickDefaults, setQuickDefaults] = useState<{ timeOfDay: string; daysMask: number } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBit, setSelectedBit] = useState<number | null>(null);

  const nowMs = useNowTick();
  const timezone = households.find((household) => household.id === activeHouseholdId)?.timezone ?? "Asia/Ho_Chi_Minh";
  const nextSchedule = useMemo(() => selectNextSchedule(schedules, timezone, nowMs), [schedules, timezone, nowMs]);
  const { todayBit, monthLabel } = useMemo(() => getZoneClockMeta(timezone, nowMs), [timezone, nowMs]);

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

  const voiceTitleById = new Map(voices.map((v) => [v.id, v.title]));
  const enabledCount = schedules.filter((s) => s.is_enabled).length;
  const activeDayBit = selectedBit ?? todayBit;

  const openCreateModal = (defaults?: { timeOfDay: string; daysMask: number }) => {
    setEditing(null);
    setQuickDefaults(defaults ?? null);
    setModalOpen(true);
  };

  const sortedItems = (
    selectedBit === null
      ? schedules
      : schedules.filter((s) => (s.days_mask & selectedBit) !== 0)
  )
    .slice()
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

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
              onAdd={() => openCreateModal()}
            />

            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <AppText variant="label">{monthLabel}</AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSelectedBit(todayBit)}
                  style={{
                    minHeight: 30,
                    borderRadius: LUMO_RADIUS.pill,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    paddingHorizontal: 10,
                    justifyContent: "center",
                  }}
                >
                  <AppText variant="caption" color={colors.textSecondary}>Hôm nay</AppText>
                </Pressable>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: colors.bgMuted,
                  padding: 3,
                  gap: 2,
                }}
              >
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: viewMode === "calendar" }}
                  onPress={() => setViewMode("calendar")}
                  style={{
                    minHeight: 30,
                    borderRadius: LUMO_RADIUS.pill,
                    backgroundColor: viewMode === "calendar" ? colors.surface : "transparent",
                    paddingHorizontal: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <CalendarDays size={13} color={viewMode === "calendar" ? colors.text : colors.textSecondary} />
                  <AppText variant="caption" color={viewMode === "calendar" ? colors.text : colors.textSecondary}>Lịch</AppText>
                </Pressable>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: viewMode === "list" }}
                  onPress={() => setViewMode("list")}
                  style={{
                    minHeight: 30,
                    borderRadius: LUMO_RADIUS.pill,
                    backgroundColor: viewMode === "list" ? colors.surface : "transparent",
                    paddingHorizontal: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <List size={13} color={viewMode === "list" ? colors.text : colors.textSecondary} />
                  <AppText variant="caption" color={viewMode === "list" ? colors.text : colors.textSecondary}>Danh sách</AppText>
                </Pressable>
              </View>
            </View>

            <ScheduleDayStrip
              schedules={schedules}
              timezone={timezone}
              selectedBit={viewMode === "calendar" ? activeDayBit : selectedBit}
              onSelectBit={(bit) => setSelectedBit(viewMode === "calendar" ? (bit ?? todayBit) : bit)}
            />

            {actionError ? (
              <SurfaceCard tone="danger" style={{ padding: 12 }}>
                <AppText variant="label" color={colors.dangerInk}>{actionError}</AppText>
              </SurfaceCard>
            ) : null}

            {viewMode === "calendar" ? (
              <View style={{ gap: 8 }}>
                <ScheduleDayGrid
                  schedules={schedules}
                  timezone={timezone}
                  activeDayBit={activeDayBit}
                  nowMs={nowMs}
                  voiceTitleById={voiceTitleById}
                  onQuickAdd={(timeOfDay, bit) => openCreateModal({ timeOfDay, daysMask: bit })}
                  onEdit={(target) => {
                    setQuickDefaults(null);
                    setEditing(target);
                    setModalOpen(true);
                  }}
                />
                <AppText variant="caption" color={colors.textMuted} style={{ textAlign: "center" }}>
                  Chạm khung giờ trống để thêm nhanh hoặc chạm thẻ lịch để sửa.
                </AppText>
              </View>
            ) : schedules.length === 0 ? (
              <EmptyStateCard
                icon={<CalendarClock size={26} color={colors.accentInk} />}
                title="Chưa có lịch nhắc"
                description="Tạo lịch uống thuốc hoặc chào sáng để Hub tự phát đúng giờ."
                ctaLabel="Thêm"
                onAction={() => openCreateModal()}
              />
            ) : sortedItems.length === 0 ? (
              <EmptyStateCard
                icon={<CalendarClock size={24} color={colors.accentInk} />}
                title="Không có lịch trong ngày này"
                description="Chọn ngày khác hoặc hiện tất cả."
                ctaLabel="Hiện tất cả"
                onAction={() => setSelectedBit(null)}
              />
            ) : (
              <SurfaceCard style={{ paddingHorizontal: 13, paddingVertical: 4 }}>
                {sortedItems.map((item, idx) => (
                  <ScheduleRowCard
                    key={item.id}
                    item={item}
                    voiceTitle={item.voice_message_id ? voiceTitleById.get(item.voice_message_id) : undefined}
                    busy={busyId === item.id}
                    showDivider={idx > 0}
                    onToggle={(target) => void handleToggle(target)}
                    onEdit={(target) => {
                      setQuickDefaults(null);
                      setEditing(target);
                      setModalOpen(true);
                    }}
                  />
                ))}
              </SurfaceCard>
            )}

          </View>
        )}
      </ScrollView>

      {activeHouseholdId !== null ? (
        <ScheduleFormModal
          visible={modalOpen}
          householdId={activeHouseholdId}
          voices={voices}
          editingSchedule={editing}
          initialTime={quickDefaults?.timeOfDay}
          initialDaysMask={quickDefaults?.daysMask}
          onClose={() => setModalOpen(false)}
          onSaved={refreshSchedules}
          onVoicesChanged={refreshVoices}
          onDelete={handleDelete}
        />
      ) : null}
    </SafeAreaView>
  );
}
