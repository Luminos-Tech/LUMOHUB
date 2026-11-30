"use client";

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

  const nextSchedule = useMemo(() => {
    const enabled = schedules
      .filter((s) => s.is_enabled)
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
    if (enabled.length === 0) return null;
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    return enabled.find((s) => s.time_of_day >= nowHHMM) ?? enabled[0] ?? null;
  }, [schedules]);

  if (loadingBootstrap) return <SkeletonList rows={3} />;
  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  if (activeHouseholdId === null) {
    return (
      <div className="max-w-3xl mx-auto">
        <EmptyStateCard
          icon={<CalendarClock className="h-6 w-6" />}
          title="Chưa có ngôi nhà để đặt lịch nhắc"
          description="Hãy tạo ngôi nhà hoặc nhập mã mời ở mục Bình An trước."
          ctaLabel="Về mục Bình An"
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
    { key: "morning", title: "Buổi sáng (05:00 – 11:59)" },
    { key: "afternoon", title: "Buổi trưa và chiều (12:00 – 17:59)" },
    { key: "evening", title: "Buổi tối (18:00 – 04:59)" },
  ];

  const grouped = sections
    .map((sec) => ({
      ...sec,
      items: schedules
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

      {actionError ? (
        <p role="alert" className="rounded-subcard bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {actionError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {grouped.length === 0 ? (
            <EmptyStateCard
              icon={<CalendarClock className="h-6 w-6" />}
              title="Chưa có lịch nhắc chăm sóc nào"
              description="Thêm nhắc uống thuốc, chào buổi sáng hoặc lời hỏi thăm để LUMO Hub tự phát đúng giờ."
              ctaLabel="Tạo lịch nhắc đầu tiên"
              onAction={() => {
                setEditing(null);
                setModalOpen(true);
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

        <aside className="min-w-0 space-y-4 lg:col-span-4">
          <section className="lumo-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
              <h2 className="text-[15px] font-bold text-ink">Nhắc điểm danh 1 chạm</h2>
            </div>
            <p className="text-xs text-ink-secondary">
              Chọn nhanh các khung giờ quen thuộc để LUMO Hub nhắc ba mẹ bấm nút điểm danh trong ngày.
            </p>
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
                      "lumo-pressable min-h-[46px] rounded-btn px-3 py-2 flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-1 text-center lg:text-left transition-colors disabled:opacity-60",
                      matched
                        ? "bg-accent-soft text-accent-ink"
                        : "bg-bg-muted text-ink hover:bg-accent-soft"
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
            className="lumo-card lumo-pressable lumo-card-interactive p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-9 w-9 rounded-subcard bg-accent-soft text-accent-ink flex items-center justify-center shrink-0">
                <Mic aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">Dùng giọng con cháu</p>
                <p className="text-xs text-ink-secondary tabular-nums">
                  {voices.length > 0 ? `Đang có ${voices.length}/4 bản thu gán được vào lịch` : "Thu giọng thật trong Studio Lời Nhắn"}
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
