"use client";

import { selectNextSchedule } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock } from "lucide-react";
import type { ScheduleRead } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { NextScheduleHero } from "@/app/(family)/lich-nhac/_components/NextScheduleHero";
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRead | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedBit, setSelectedBit] = useState<number | null>(null);

  const nowMs = useNowTick();
  const timezone = households.find((household) => household.id === activeHouseholdId)?.timezone ?? "Asia/Ho_Chi_Minh";
  const nextSchedule = useMemo(() => selectNextSchedule(schedules, timezone, nowMs), [schedules, timezone, nowMs]);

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

  const sortedItems = (
    selectedBit === null
      ? schedules
      : schedules.filter((s) => (s.days_mask & selectedBit) !== 0)
  )
    .slice()
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  return (
    <div className="space-y-4">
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
        <p role="alert" className="rounded-subcard bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {actionError}
        </p>
      ) : null}

      <div className="space-y-4">
        {schedules.length === 0 ? (
          <EmptyStateCard
            icon={<CalendarClock className="h-6 w-6" />}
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
              setEditing(item);
              setModalOpen(true);
            }}
            onToggle={(item) => void handleToggle(item)}
          />
        )}
      </div>

      <ScheduleFormModal
        open={modalOpen}
        householdId={activeHouseholdId}
        voices={voices}
        editingSchedule={editing}
        onClose={() => setModalOpen(false)}
        onSaved={refreshSchedules}
      />
    </div>
  );
}
