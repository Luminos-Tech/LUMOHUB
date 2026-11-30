"use client";

import React, { useEffect, useState } from "react";
import { HouseholdPatchSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { TouchButton } from "@/components/ui/TouchButton";

interface QuietHoursSheetContentProps {
  householdId: number;
  onSaved?: () => Promise<void>;
}

export function QuietHoursSheetContent({
  householdId,
  onSaved,
}: QuietHoursSheetContentProps) {
  const households = useFamilyStore((s) => s.households);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const currentHh = households.find((h) => h.id === householdId);

  const [quietEnabled, setQuietEnabled] = useState(currentHh?.quiet_hours_enabled ?? true);
  const [quietStart, setQuietStart] = useState(currentHh?.quiet_start_time ?? "21:30");
  const [quietEnd, setQuietEnd] = useState(currentHh?.quiet_end_time ?? "06:00");
  const [silenceHours, setSilenceHours] = useState(currentHh?.silence_threshold_hours ?? 12);
  const [neighborName, setNeighborName] = useState(currentHh?.neighbor_name ?? "");
  const [neighborPhone, setNeighborPhone] = useState(currentHh?.neighbor_phone ?? "");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!currentHh) return;
    if (typeof currentHh.quiet_hours_enabled === "boolean") setQuietEnabled(currentHh.quiet_hours_enabled);
    if (currentHh.quiet_start_time) setQuietStart(currentHh.quiet_start_time);
    if (currentHh.quiet_end_time) setQuietEnd(currentHh.quiet_end_time);
    if (typeof currentHh.silence_threshold_hours === "number") {
      setSilenceHours(currentHh.silence_threshold_hours);
    }
    setNeighborName(currentHh.neighbor_name ?? "");
    setNeighborPhone(currentHh.neighbor_phone ?? "");
  }, [currentHh]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = HouseholdPatchSchema.safeParse({
      quiet_hours_enabled: quietEnabled,
      quiet_start_time: quietStart,
      quiet_end_time: quietEnd,
      silence_threshold_hours: silenceHours,
      neighbor_name: neighborName.trim() || null,
      neighbor_phone: neighborPhone.trim() || null,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: "Giờ yên tĩnh hoặc ngưỡng im lặng chưa đúng định dạng." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchHousehold(householdId, parsed.data);
      await bootstrap();
      if (onSaved) await onSaved();
      setFeedback({ type: "ok", msg: "Đã lưu Giờ yên tĩnh và ngưỡng theo dõi im lặng." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới chỉnh được mục này." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <div className="flex items-center justify-between gap-3 lumo-subcard p-3.5">
        <div>
          <p className="text-sm font-bold text-ink">Bật Giờ yên tĩnh ban đêm</p>
          <p className="text-xs text-ink-secondary">
            Tạm tắt lời nhắc thường trên loa (vẫn phát cảnh báo khẩn cấp).
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={quietEnabled}
          onClick={() => setQuietEnabled((v) => !v)}
          className={
            quietEnabled
              ? "min-h-[44px] rounded-full border border-accent bg-accent-soft px-4 text-sm font-semibold text-accent shrink-0"
              : "min-h-[44px] rounded-full border border-border bg-offline-soft px-4 text-sm font-semibold text-offline shrink-0"
          }
        >
          {quietEnabled ? "Đang bật" : "Đang tắt"}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="sheet-qh-start" className="block text-sm font-semibold text-ink mb-1">Từ giờ</label>
          <input
            id="sheet-qh-start"
            type="time"
            value={quietStart}
            onChange={(e) => setQuietStart(e.target.value)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base tabular-nums text-ink"
          />
        </div>
        <div>
          <label htmlFor="sheet-qh-end" className="block text-sm font-semibold text-ink mb-1">Đến giờ</label>
          <input
            id="sheet-qh-end"
            type="time"
            value={quietEnd}
            onChange={(e) => setQuietEnd(e.target.value)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base tabular-nums text-ink"
          />
        </div>
        <div>
          <label htmlFor="sheet-silence-h" className="block text-sm font-semibold text-ink mb-1">Ngưỡng im lặng (h)</label>
          <input
            id="sheet-silence-h"
            type="number"
            min={4}
            max={24}
            value={silenceHours}
            onChange={(e) => setSilenceHours(Number(e.target.value))}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base tabular-nums text-ink"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sheet-nb-name" className="block text-sm font-semibold text-ink mb-1">Tên hàng xóm hỗ trợ</label>
          <input
            id="sheet-nb-name"
            type="text"
            value={neighborName}
            onChange={(e) => setNeighborName(e.target.value)}
            placeholder="Ví dụ: Cô Tư hàng xóm"
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base text-ink"
          />
        </div>
        <div>
          <label htmlFor="sheet-nb-phone" className="block text-sm font-semibold text-ink mb-1">SĐT hàng xóm</label>
          <input
            id="sheet-nb-phone"
            type="tel"
            value={neighborPhone}
            onChange={(e) => setNeighborPhone(e.target.value)}
            placeholder="090..."
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base tabular-nums text-ink"
          />
        </div>
      </div>

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe" : "text-sm font-semibold text-danger"}>
          {feedback.msg}
        </p>
      ) : null}

      <TouchButton type="submit" fullWidth loading={busy}>
        Lưu cấu hình ngôi nhà
      </TouchButton>
    </form>
  );
}
