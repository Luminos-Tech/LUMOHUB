"use client";

import React, { useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import {
  formatLocalDateIso,
  resolveHubAudioCodec,
  selectNextSchedule,
  type ElderRead,
  type ScheduleRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { hapticFeedback } from "@/lib/haptics";
import { useNowTick } from "@/hooks/useNowTick";
import { useFamilyStore } from "@/stores/family-store";
import { navigateFamily, pushToast } from "@/stores/ui-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { NextScheduleHero } from "@/app/(family)/lich-nhac/_components/NextScheduleHero";
import { ScheduleMonthCalendar } from "@/app/(family)/lich-nhac/_components/ScheduleMonthCalendar";
import { DayChecklistCard } from "@/app/(family)/lich-nhac/_components/DayChecklistCard";
import { ScheduleFormModal, type ScheduleInitialDraft } from "@/app/(family)/lich-nhac/_components/ScheduleFormModal";

export function LichNhacView() {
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

  if (loadingBootstrap) return <SkeletonList rows={3} />;
  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  if (activeHouseholdId === null) {
    return (
      <div className="max-w-3xl mx-auto">
        <EmptyStateCard
          icon={<CalendarClock className="h-6 w-6" />}
          title="Chưa có ngôi nhà"
          description="Tạo nhà hoặc nhập mã mời tại mục Bình An."
          ctaLabel="Về Bình An"
          onAction={() => navigateFamily("/binh-an")}
        />
      </div>
    );
  }

  const handleToggleEnable = async (item: ScheduleRead) => {
    hapticFeedback.light();
    setBusyId(item.id);
    setActionError(null);
    try {
      await apiClient.patchSchedule(item.id, { is_enabled: !item.is_enabled });
      await refreshSchedules();
      pushToast(item.is_enabled ? "Đã tạm tắt lịch nhắc" : "Đã bật lịch nhắc", "info");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa cập nhật được lịch nhắc.");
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
    <div className="space-y-4 sm:space-y-5">
      <NextScheduleHero
        nextSchedule={nextSchedule}
        enabledCount={enabledCount}
        totalCount={schedules.length}
        voiceTitle={nextSchedule?.voice_message_id ? voiceTitleById.get(nextSchedule.voice_message_id) ?? null : null}
        onAdd={openCreateModal}
      />

      {actionError ? (
        <p role="alert" className="rounded-subcard bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {actionError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 lg:col-span-5">
          <ScheduleMonthCalendar
            monthYear={monthYear}
            selectedDateIso={selectedDateIso}
            todayIso={todayIso}
            schedules={schedules}
            elders={elders}
            onChangeMonth={setMonthYear}
            onSelectDate={setSelectedDateIso}
          />
        </div>

        <div className="min-w-0 lg:col-span-7">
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
        </div>
      </div>

      <ScheduleFormModal
        open={modalOpen}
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
      />
    </div>
  );
}
