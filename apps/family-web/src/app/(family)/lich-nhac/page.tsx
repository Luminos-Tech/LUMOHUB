"use client";

import { selectNextSchedule } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, ChevronRight, Mic, Sparkles } from "lucide-react";
import clsx from "clsx";
import type { ScheduleRead } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { NextScheduleHero } from "@/app/(family)/lich-nhac/_components/NextScheduleHero";
import { ScheduleDayStrip, type SchedulePeriod } from "@/app/(family)/lich-nhac/_components/ScheduleDayStrip";
import { ScheduleTimelineSection } from "@/app/(family)/lich-nhac/_components/ScheduleTimelineSection";
import { ScheduleFormModal } from "@/app/(family)/lich-nhac/_components/ScheduleFormModal";

const QUICK_PRESETS = [
  { hhmm: "08:00", label: "Chào sáng", title: "Nhắc điểm danh buổi sáng" },
  { hhmm: "12:00", label: "Nghỉ trưa", title: "Nhắc điểm danh buổi trưa" },
  { hhmm: "20:00", label: "Buổi tối", title: "Nhắc điểm danh buổi tối" },
] as const;

function periodOfTime(hhmm: string): "morning" | "afternoon" | "evening" {
  const hour = Number(hhmm.slice(0, 2));
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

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
  const [presetBusy, setPresetBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedBit, setSelectedBit] = useState<number | null>(null);
  const [period, setPeriod] = useState<SchedulePeriod>("all");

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

  const handleQuickPreset = async (preset: (typeof QUICK_PRESETS)[number]) => {
    if (presetBusy) return;
    setPresetBusy(true);
    setActionError(null);
    const existing = schedules.find(
      (s) => s.schedule_type === "checkin_prompt" && s.time_of_day === preset.hhmm
    );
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

  const grouped = sections
    .filter((sec) => period === "all" || sec.key === period)
    .map((sec) => ({
      ...sec,
      items: dayFiltered
        .filter((s) => periodOfTime(s.time_of_day) === sec.key)
        .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day)),
    }))
    .filter((sec) => sec.items.length > 0);

  return (
    <div className="space-y-4 sm:space-y-5">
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
        <p role="alert" className="rounded-subcard bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {actionError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {schedules.length === 0 ? (
            <EmptyStateCard
              icon={<CalendarClock className="h-6 w-6" />}
              title="Chưa có lịch nhắc"
              description="Tạo lịch uống thuốc hoặc chào sáng để Hub tự phát đúng giờ."
              ctaLabel="Thêm lịch đầu tiên"
              onAction={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            />
          ) : grouped.length === 0 ? (
            <EmptyStateCard
              icon={<CalendarClock className="h-6 w-6" />}
              title="Không có lịch ở mục đã chọn"
              description="Thử chọn ngày khác hoặc hiển thị tất cả lịch nhắc."
              ctaLabel="Hiện tất cả"
              onAction={() => {
                setSelectedBit(null);
                setPeriod("all");
              }}
            />
          ) : (
            grouped.map((sec) => (
              <ScheduleTimelineSection
                key={sec.key}
                title={sec.title}
                items={sec.items}
                voiceTitleById={voiceTitleById}
                busyId={busyId}
                onEdit={(item) => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={(item) => void handleToggle(item)}
              />
            ))
          )}
        </div>

        <aside className="min-w-0 space-y-4 lg:col-span-4 lg:border-l lg:border-border lg:pl-6">
          <section className="pt-4 border-t border-border lg:pt-0 lg:border-t-0 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles aria-hidden="true" className="h-4 w-4 text-plum-ink shrink-0" />
              <h2 className="text-[15px] font-bold text-ink">Điểm danh nhanh</h2>
            </div>
            <div className="grid grid-cols-3 lg:grid-cols-1 gap-2">
              {QUICK_PRESETS.map((preset) => {
                const matched = schedules.find(
                  (s) => s.schedule_type === "checkin_prompt" && s.time_of_day === preset.hhmm && s.is_enabled
                );
                return (
                  <button
                    key={preset.hhmm}
                    type="button"
                    disabled={presetBusy}
                    aria-pressed={Boolean(matched)}
                    onClick={() => void handleQuickPreset(preset)}
                    className={clsx(
                      "lumo-pressable min-h-[44px] rounded-full px-3.5 py-2 flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-1 text-center lg:text-left transition-colors disabled:opacity-60",
                      matched
                        ? "bg-plum-soft text-plum-ink"
                        : "bg-bg-muted text-ink hover:bg-plum-soft/60"
                    )}
                  >
                    <span className="text-xs sm:text-sm font-bold leading-tight">{preset.label}</span>
                    <span className="text-xs font-bold tabular-nums">{preset.hhmm}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <Link
            href="/loi-nhan"
            className="lumo-pressable pt-4 border-t border-border flex items-center justify-between gap-3 hover:opacity-85"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-9 w-9 rounded-full bg-warm-soft text-warm-ink flex items-center justify-center shrink-0">
                <Mic aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">Giọng con cháu</p>
                <p className="text-xs text-ink-secondary tabular-nums">
                  {voices.length > 0 ? `${voices.length}/4 bản thu sẵn sàng` : "Thu tại Lời nhắn"}
                </p>
              </div>
            </div>
            <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0" />
          </Link>
        </aside>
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
