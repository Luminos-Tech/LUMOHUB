"use client";

import { selectNextSchedule, type ScheduleRead } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { CalendarClock, CalendarDays, List } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { NextScheduleHero } from "@/app/(family)/lich-nhac/_components/NextScheduleHero";
import { getCalendarWeekInZone } from "@/app/(family)/lich-nhac/_components/schedule-calendar-utils";
import { ScheduleCalendarGrid } from "@/app/(family)/lich-nhac/_components/ScheduleCalendarGrid";
import { ScheduleDayStrip } from "@/app/(family)/lich-nhac/_components/ScheduleDayStrip";
import { ScheduleTimelineSection } from "@/app/(family)/lich-nhac/_components/ScheduleTimelineSection";
import { ScheduleFormModal } from "@/app/(family)/lich-nhac/_components/ScheduleFormModal";

export default function LichNhacPage() {
  const router = useRouter();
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
  const [selectedBit, setSelectedBit] = useState<number | null>(null);

  const nowMs = useNowTick();
  const timezone = households.find((household) => household.id === activeHouseholdId)?.timezone ?? "Asia/Ho_Chi_Minh";
  const nextSchedule = useMemo(() => selectNextSchedule(schedules, timezone, nowMs), [schedules, timezone, nowMs]);
  const { todayBit, monthLabel } = useMemo(() => getCalendarWeekInZone(timezone, nowMs), [timezone, nowMs]);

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
          onAction={() => router.push("/binh-an")}
        />
      </div>
    );
  }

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

  const voiceTitleById = new Map(voices.map((v) => [v.id, v.title]));
  const enabledCount = schedules.filter((s) => s.is_enabled).length;
  const activeDayBit = selectedBit ?? todayBit;

  const sortedItems = (
    selectedBit === null
      ? schedules
      : schedules.filter((s) => (s.days_mask & selectedBit) !== 0)
  )
    .slice()
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  const openCreateModal = (defaults?: { timeOfDay: string; daysMask: number }) => {
    setEditing(null);
    setQuickDefaults(defaults ?? null);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <NextScheduleHero
        nextSchedule={nextSchedule}
        enabledCount={enabledCount}
        totalCount={schedules.length}
        voiceTitle={nextSchedule?.voice_message_id ? voiceTitleById.get(nextSchedule.voice_message_id) ?? null : null}
        onAdd={() => openCreateModal()}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm sm:text-base font-bold text-ink">{monthLabel}</h2>
          <button
            type="button"
            onClick={() => setSelectedBit(todayBit)}
            className="lumo-pressable min-h-[32px] rounded-full border border-border bg-surface px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
          >
            Hôm nay
          </button>
        </div>

        <div role="tablist" aria-label="Kiểu xem lịch nhắc" className="inline-flex rounded-full bg-bg-muted p-0.5 gap-0.5">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "calendar"}
            onClick={() => setViewMode("calendar")}
            className={clsx(
              "min-h-[32px] inline-flex items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors",
              viewMode === "calendar" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
            )}
          >
            <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Lịch</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={clsx(
              "min-h-[32px] inline-flex items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors",
              viewMode === "list" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
            )}
          >
            <List aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Danh sách</span>
          </button>
        </div>
      </div>

      {actionError ? (
        <p role="alert" className="rounded-subcard bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {actionError}
        </p>
      ) : null}

      {viewMode === "calendar" ? (
        <div className="space-y-3">
          <div className="md:hidden">
            <ScheduleDayStrip
              schedules={schedules}
              timezone={timezone}
              selectedBit={activeDayBit}
              onSelectBit={(bit) => setSelectedBit(bit ?? todayBit)}
            />
          </div>

          <ScheduleCalendarGrid
            schedules={schedules}
            timezone={timezone}
            activeDayBit={activeDayBit}
            nowMs={nowMs}
            voiceTitleById={voiceTitleById}
            onSelectDayBit={(bit) => setSelectedBit(bit)}
            onQuickAdd={(timeOfDay, bit) => openCreateModal({ timeOfDay, daysMask: bit })}
            onEdit={(item) => {
              setQuickDefaults(null);
              setEditing(item);
              setModalOpen(true);
            }}
          />
          <p className="text-xs text-ink-muted text-center">
            Chạm vào khung giờ trống để thêm lịch nhanh, hoặc chạm vào thẻ lịch để chỉnh sửa.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <ScheduleDayStrip
            schedules={schedules}
            timezone={timezone}
            selectedBit={selectedBit}
            onSelectBit={setSelectedBit}
          />

          {schedules.length === 0 ? (
            <EmptyStateCard
              icon={<CalendarClock className="h-6 w-6" />}
              title="Chưa có lịch nhắc"
              description="Tạo lịch uống thuốc hoặc chào sáng để Hub tự phát đúng giờ."
              ctaLabel="Thêm"
              onAction={() => openCreateModal()}
            />
          ) : sortedItems.length === 0 ? (
            <EmptyStateCard
              icon={<CalendarClock className="h-6 w-6" />}
              title="Không có lịch trong ngày này"
              description="Chọn ngày khác hoặc hiện tất cả."
              ctaLabel="Hiện tất cả"
              onAction={() => setSelectedBit(null)}
            />
          ) : (
            <ScheduleTimelineSection
              items={sortedItems}
              voiceTitleById={voiceTitleById}
              busyId={busyId}
              onEdit={(item) => {
                setQuickDefaults(null);
                setEditing(item);
                setModalOpen(true);
              }}
              onToggle={(item) => void handleToggle(item)}
            />
          )}
        </div>
      )}

      <ScheduleFormModal
        open={modalOpen}
        householdId={activeHouseholdId}
        voices={voices}
        editingSchedule={editing}
        initialTime={quickDefaults?.timeOfDay}
        initialDaysMask={quickDefaults?.daysMask}
        onClose={() => setModalOpen(false)}
        onSaved={refreshSchedules}
        onVoicesChanged={refreshVoices}
      />
    </div>
  );
}
