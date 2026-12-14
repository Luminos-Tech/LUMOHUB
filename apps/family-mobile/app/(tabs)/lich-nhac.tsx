import { selectNextSchedule } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import React, { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { CalendarClock } from "lucide-react-native";
import type { ScheduleRead } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { NextScheduleHero } from "@/features/lich-nhac/NextScheduleHero";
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRead | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBit, setSelectedBit] = useState<number | null>(null);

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

  const voiceTitleById = new Map(voices.map((v) => [v.id, v.title]));
  const enabledCount = schedules.filter((s) => s.is_enabled).length;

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
                ctaLabel="Thêm"
                onAction={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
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
          onClose={() => setModalOpen(false)}
          onSaved={refreshSchedules}
          onDelete={handleDelete}
        />
      ) : null}
    </SafeAreaView>
  );
}
