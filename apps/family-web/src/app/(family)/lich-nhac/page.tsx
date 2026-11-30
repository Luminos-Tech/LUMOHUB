"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, ChevronRight, HandHeart, Moon, Pill, Plus, Sun } from "lucide-react";
import clsx from "clsx";
import type { ScheduleRead, ScheduleType } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatDaysMaskVi } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { TouchButton } from "@/components/ui/TouchButton";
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

function ScheduleTypeIcon({ type }: { type: ScheduleType }) {
  switch (type) {
    case "morning_greeting":
      return <Sun aria-hidden="true" className="h-4 w-4 text-warn-ink" />;
    case "medicine":
      return <Pill aria-hidden="true" className="h-4 w-4 text-danger-ink" />;
    case "checkin_prompt":
      return <HandHeart aria-hidden="true" className="h-4 w-4 text-safe-ink" />;
    case "evening_care":
      return <Moon aria-hidden="true" className="h-4 w-4 text-accent-ink" />;
    default:
      return <CalendarClock aria-hidden="true" className="h-4 w-4 text-accent-ink" />;
  }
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
          tts_text: "Ba mẹ ơi, bấm nút giữa trên loa LUMO để con cháu biết nhà mình bình an nhé.",
          is_enabled: true,
        });
      }
      await refreshSchedules();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa bật được nhắc điểm danh.");
    }
  };

  const voiceTitleById = new Map(voices.map((v) => [v.id, v.title]));
  const sections: Array<{ key: "morning" | "afternoon" | "evening"; title: string }> = [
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
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-[22px] font-bold text-ink leading-snug text-balance">
            Lịch nhắc chăm sóc
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            {nextSchedule
              ? `Sắp phát lúc ${nextSchedule.time_of_day} · ${nextSchedule.title}`
              : "Chưa có lịch nhắc nào đang bật"}
          </p>
        </div>

        <TouchButton
          size="sm"
          className="min-h-[40px] whitespace-nowrap shrink-0"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>Thêm lịch</span>
        </TouchButton>
      </div>

      <div className="lumo-card p-3.5 sm:p-4 space-y-2">
        <p className="text-xs font-semibold text-ink-secondary">
          Bật nhanh nhắc điểm danh trong ngày:
        </p>
        <div className="grid grid-cols-3 gap-2">
          {QUICK_PRESETS.map((preset) => {
            const matched = schedules.find(
              (s) => s.schedule_type === "checkin_prompt" && s.time_of_day === preset.hhmm && s.is_enabled
            );
            return (
              <button
                key={preset.hhmm}
                type="button"
                aria-pressed={Boolean(matched)}
                onClick={() => void handleQuickPreset(preset)}
                className={clsx(
                  "lumo-pressable min-h-[44px] rounded-subcard border px-2.5 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center",
                  matched
                    ? "border-accent bg-accent-soft text-accent-ink"
                    : "border-border bg-surface-elevated text-ink-secondary hover:bg-bg-muted"
                )}
              >
                <span className="text-xs font-bold leading-tight">{preset.label}</span>
                <span className="text-[11px] font-semibold tabular-nums leading-none">{preset.hhmm}</span>
              </button>
            );
          })}
        </div>
      </div>

      {actionError ? (
        <p role="alert" className="rounded-subcard bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
          {actionError}
        </p>
      ) : null}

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
        <div className="space-y-4">
          {grouped.map((sec) => (
            <section key={sec.key} className="space-y-2">
              <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                {sec.title}
              </h2>
              <div className="lumo-card overflow-hidden divide-y divide-border">
                {sec.items.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(item);
                        setModalOpen(true);
                      }}
                      className={clsx(
                        "min-h-[48px] flex-1 min-w-0 flex items-center gap-3 text-left rounded-btn hover:bg-surface-elevated px-2 -mx-2 py-1 transition-opacity",
                        !item.is_enabled && "opacity-65"
                      )}
                    >
                      <span className="min-w-[60px] rounded-subcard bg-surface-elevated border border-border px-2 py-1.5 text-center text-sm sm:text-base font-bold text-accent-ink tabular-nums shrink-0">
                        {item.time_of_day}
                      </span>
                      <span className="hidden sm:inline-flex h-8 w-8 rounded-btn bg-surface-elevated border border-border items-center justify-center shrink-0">
                        <ScheduleTypeIcon type={item.schedule_type} />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm sm:text-[15px] font-semibold text-ink truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-ink-secondary truncate">
                          {formatDaysMaskVi(item.days_mask)} ·{" "}
                          {item.voice_message_id
                            ? `Giọng gia đình: ${voiceTitleById.get(item.voice_message_id) ?? "Đã chọn"}`
                            : item.tts_text || "Giọng đọc LUMO"}
                        </p>
                      </div>
                      <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0" />
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.is_enabled}
                      aria-label={`Bật tắt ${item.title}`}
                      disabled={busyId === item.id}
                      onClick={() => void handleToggle(item)}
                      className={clsx(
                        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200",
                        item.is_enabled
                          ? "border-accent bg-accent"
                          : "border-border-strong bg-offline-soft"
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={clsx(
                          "inline-block h-5 w-5 rounded-full bg-on-accent shadow-sm transition-transform duration-200",
                          item.is_enabled ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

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
