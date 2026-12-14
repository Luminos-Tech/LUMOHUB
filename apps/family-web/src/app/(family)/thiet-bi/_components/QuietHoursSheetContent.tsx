"use client";

import React, { useEffect, useState } from "react";
import clsx from "clsx";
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
  const [address, setAddress] = useState(currentHh?.address ?? "");
  const [neighborName, setNeighborName] = useState(currentHh?.neighbor_name ?? "");
  const [neighborPhone, setNeighborPhone] = useState(currentHh?.neighbor_phone ?? "");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!currentHh) return;
    if (typeof currentHh.quiet_hours_enabled === "boolean") setQuietEnabled(currentHh.quiet_hours_enabled);
    if (currentHh.quiet_start_time) setQuietStart(currentHh.quiet_start_time);
    if (currentHh.quiet_end_time) setQuietEnd(currentHh.quiet_end_time);
    if (typeof currentHh.silence_threshold_hours === "number") setSilenceHours(currentHh.silence_threshold_hours);
    setAddress(currentHh.address ?? "");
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
      address: address.trim() || null,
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
      setFeedback({ type: "ok", msg: "Đã lưu quy tắc ngôi nhà, địa chỉ và liên hệ hỗ trợ." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới chỉnh được mục này." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
      <div className="rounded-2xl bg-bg-muted/55 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">Giờ yên tĩnh</p>
            <p className="text-xs text-ink-secondary">
              Tắt nhắc thường ban đêm, giữ cảnh báo khẩn.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={quietEnabled}
            aria-label="Bật tắt Giờ yên tĩnh"
            onClick={() => setQuietEnabled((v) => !v)}
            className={clsx(
              "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200",
              quietEnabled ? "border-accent bg-accent" : "border-border-strong bg-offline-soft"
            )}
          >
            <span
              aria-hidden="true"
              className={clsx(
                "inline-block h-5 w-5 rounded-full bg-on-accent shadow-sm transition-transform duration-200",
                quietEnabled ? "translate-x-6" : "translate-x-1"
              )}
            />
          </button>
        </div>

        <div className={clsx("grid grid-cols-2 gap-2.5 pt-2.5 border-t border-border/70 transition-opacity", !quietEnabled && "opacity-50 pointer-events-none")}>
          <div>
            <label htmlFor="sheet-qh-start" className="block text-[11px] font-semibold text-ink-secondary mb-1">Bắt đầu</label>
            <input
              id="sheet-qh-start"
              type="time"
              disabled={!quietEnabled}
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm font-semibold tabular-nums text-ink"
            />
          </div>
          <div>
            <label htmlFor="sheet-qh-end" className="block text-[11px] font-semibold text-ink-secondary mb-1">Kết thúc</label>
            <input
              id="sheet-qh-end"
              type="time"
              disabled={!quietEnabled}
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm font-semibold tabular-nums text-ink"
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-bg-muted/55 px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor="sheet-silence-h" className="block text-sm font-bold text-ink">Ngưỡng im lặng</label>
          <p className="text-xs text-ink-secondary">Báo khi không tương tác (4 - 24 giờ)</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <input
            id="sheet-silence-h"
            type="number"
            min={4}
            max={24}
            value={silenceHours}
            onChange={(e) => setSilenceHours(Number(e.target.value))}
            className="w-16 min-h-[38px] rounded-xl border border-border bg-surface px-2 text-center text-sm font-bold tabular-nums text-ink"
          />
          <span className="text-xs font-semibold text-ink-secondary">giờ</span>
        </div>
      </div>

      <div className="rounded-2xl bg-bg-muted/55 p-3.5 space-y-2.5">
        <div>
          <label htmlFor="sheet-hh-address" className="block text-xs font-semibold text-ink-secondary mb-1">
            Địa chỉ nhà
          </label>
          <input
            id="sheet-hh-address"
            type="text"
            maxLength={255}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Số nhà, đường, phường/xã..."
            className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label htmlFor="sheet-nb-name" className="block text-xs font-semibold text-ink-secondary mb-1">Hàng xóm tin cậy</label>
            <input
              id="sheet-nb-name"
              type="text"
              value={neighborName}
              onChange={(e) => setNeighborName(e.target.value)}
              placeholder="Ví dụ: Cô Tư"
              className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="sheet-nb-phone" className="block text-xs font-semibold text-ink-secondary mb-1">SĐT hàng xóm</label>
            <input
              id="sheet-nb-phone"
              type="tel"
              value={neighborPhone}
              onChange={(e) => setNeighborPhone(e.target.value)}
              placeholder="090..."
              className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm tabular-nums text-ink"
            />
          </div>
        </div>
      </div>

      {feedback ? (
        <p role="status" className={clsx("rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold", feedback.type === "ok" ? "bg-safe-soft text-safe-ink" : "bg-danger-soft text-danger-ink")}>
          {feedback.msg}
        </p>
      ) : null}

      <TouchButton type="submit" fullWidth loading={busy}>Lưu</TouchButton>
    </form>
  );
}
