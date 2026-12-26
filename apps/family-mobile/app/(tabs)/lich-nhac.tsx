import React, { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { CalendarClock } from "lucide-react-native";
import {
  formatLocalDateIso,
  LUMO_RADIUS,
  resolveHubAudioCodec,
  selectNextSchedule,
  type ElderRead,
  type ScheduleRead,
} from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useLumoTheme } from "@/context/ThemeContext";
import { DayChecklistCard } from "@/features/lich-nhac/DayChecklistCard";
import { NextScheduleHero } from "@/features/lich-nhac/NextScheduleHero";
import { ScheduleFormModal, type ScheduleInitialDraft } from "@/features/lich-nhac/ScheduleFormModal";
import { ScheduleMonthCalendar } from "@/features/lich-nhac/ScheduleMonthCalendar";
import { usePullRefresh } from "@/hooks/usePullRefresh";
import { ApiError, apiClient } from "@/lib/api-client";
import { useNowTick } from "@/hooks/useNowTick";
import { useFamilyStore } from "@/stores/family-store";

export default function LichNhacScreen() {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const schedules = useFamilyStore((s) => s.schedules);
  const elders = useFamilyStore((s) => s.elders);
  const voices = useFamilyStore((s) => s.voices);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshSchedules = useFamilyStore((s) => s.refreshSchedules);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const nowMs = useNowTick();
  const timezone = households.find((h) => h.id === activeHouseholdId)?.timezone ?? "Asia/Ho_Chi_Minh";
  const todayIso = useMemo(() => formatLocalDateIso(nowMs, timezone), [nowMs, timezone]);

  const { refreshing, onRefresh } = usePullRefresh();
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => todayIso);
  const [monthYear, setMonthYear] = useState<{ year: number; month: number }>(() => {
    const [yy = 2026, mm = 1] = todayIso.split("-").map(Number);
    return { year: yy, month: mm };
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRead | null>(null);
  const [prefillDraft, setPrefillDraft] = useState<ScheduleInitialDraft | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const nextSchedule = useMemo(
    () => selectNextSchedule(schedules, timezone, nowMs),
    [schedules, timezone, nowMs]
  );

  const handleToggleEnable = async (item: ScheduleRead) => {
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

  const openCreateModal = () => {
    setEditing(null);
    setPrefillDraft(null);
    setModalOpen(true);
  };

  const openBirthdayWishModal = (elder: ElderRead) => {
    setEditing(null);
    setPrefillDraft({
      scheduleType: "birthday",
      title: `Chúc mừng sinh nhật ${elder.display_name}`,
      scheduledDate: selectedDateIso,
      timeOfDay: "08:00",
      ttsText: `Chúc mừng sinh nhật ${elder.display_name}! Con chúc ${elder.display_name} luôn mạnh khỏe, bình an và thật nhiều niềm vui bên gia đình.`,
    });
    setModalOpen(true);
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar title="Lịch nhắc" />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 12 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.accentInk} />
        }
      >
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
          <View style={{ gap: 12 }}>
            <NextScheduleHero
              nextSchedule={nextSchedule}
              enabledCount={enabledCount}
              totalCount={schedules.length}
              voiceTitle={nextSchedule?.voice_message_id ? voiceTitleById.get(nextSchedule.voice_message_id) ?? null : null}
              onAdd={openCreateModal}
            />

            {actionError ? (
              <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
                <AppText variant="caption" color={colors.dangerInk}>{actionError}</AppText>
              </View>
            ) : null}

            <ScheduleMonthCalendar
              monthYear={monthYear}
              selectedDateIso={selectedDateIso}
              todayIso={todayIso}
              schedules={schedules}
              elders={elders}
              onChangeMonth={setMonthYear}
              onSelectDate={setSelectedDateIso}
            />

            <DayChecklistCard
              selectedDateIso={selectedDateIso}
              todayIso={todayIso}
              timezone={timezone}
              schedules={schedules}
              elders={elders}
              voiceTitleById={voiceTitleById}
              busyId={busyId}
              onAdd={openCreateModal}
              onEdit={(item) => {
                setEditing(item);
                setPrefillDraft(null);
                setModalOpen(true);
              }}
              onCreateBirthdayWish={openBirthdayWishModal}
              onToggleEnable={handleToggleEnable}
            />
          </View>
        )}
      </ScrollView>

      {activeHouseholdId !== null ? (
        <ScheduleFormModal
          visible={modalOpen}
          householdId={activeHouseholdId}
          timezone={timezone}
          codec={resolveHubAudioCodec(overview?.hub?.capabilities)}
          voices={voices}
          editingSchedule={editing}
          prefillDraft={prefillDraft}
          initialDateIso={selectedDateIso}
          onClose={() => setModalOpen(false)}
          onSaved={refreshSchedules}
          onVoicesChanged={refreshVoices}
          onDelete={handleDelete}
        />
      ) : null}
    </SafeAreaView>
  );
}
