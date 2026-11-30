"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ElderCreateSchema, type ElderRead } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";

interface EldersSheetContentProps {
  householdId: number;
  elders: ElderRead[];
  onChanged: () => Promise<void>;
}

export function EldersSheetContent({
  householdId,
  elders,
  onChanged,
}: EldersSheetContentProps) {
  const [elderName, setElderName] = useState("");
  const [elderPhone, setElderPhone] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleAddElder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = ElderCreateSchema.safeParse({
      display_name: elderName,
      phone: elderPhone.trim() || null,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Thông tin ba mẹ chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.createElder(householdId, parsed.data);
      setElderName("");
      setElderPhone("");
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã thêm hồ sơ ba mẹ." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới thêm được hồ sơ." });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (elderId: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.deleteElder(elderId);
      setConfirmId(null);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã xóa hồ sơ." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới xóa được hồ sơ." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-secondary">
        Lưu tên gọi và số điện thoại của ba mẹ để hiển thị nút gọi nhanh 1 chạm ở màn hình Bình An và màn hình khẩn cấp.
      </p>

      {elders.length > 0 ? (
        <ul className="divide-y divide-border rounded-subcard border border-border bg-surface-elevated px-3.5">
          {elders.map((el) => (
            <li key={el.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-ink">
                {el.display_name} ·{" "}
                <span className="tabular-nums text-ink-secondary">{el.phone || "Chưa có SĐT"}</span>
              </span>
              {confirmId === el.id ? (
                <div className="flex items-center gap-2">
                  <TouchButton variant="ghost" onClick={() => setConfirmId(null)}>
                    Hủy
                  </TouchButton>
                  <TouchButton variant="danger" loading={busy} onClick={() => void handleDelete(el.id)}>
                    Xác nhận xóa
                  </TouchButton>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={`Xóa hồ sơ ${el.display_name}`}
                  disabled={busy}
                  onClick={() => setConfirmId(el.id)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-btn text-danger hover:bg-danger-soft"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="lumo-subcard p-3.5 text-sm text-ink-secondary">
          Chưa có hồ sơ ba mẹ nào trong ngôi nhà này.
        </p>
      )}

      <form onSubmit={(e) => void handleAddElder(e)} className="space-y-3 pt-2 border-t border-border">
        <p className="text-sm font-bold text-ink">Thêm hồ sơ mới</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label htmlFor="sheet-elder-name" className="sr-only">Tên ba hoặc mẹ</label>
            <input
              id="sheet-elder-name"
              type="text"
              required
              value={elderName}
              onChange={(e) => setElderName(e.target.value)}
              placeholder="Tên gọi (VD: Ba, Mẹ)"
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base text-ink"
            />
          </div>
          <div>
            <label htmlFor="sheet-elder-phone" className="sr-only">Số điện thoại</label>
            <input
              id="sheet-elder-phone"
              type="tel"
              value={elderPhone}
              onChange={(e) => setElderPhone(e.target.value)}
              placeholder="SĐT (VD: 0901234567)"
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base tabular-nums text-ink"
            />
          </div>
        </div>
        <TouchButton type="submit" fullWidth loading={busy}>
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>Thêm hồ sơ ba mẹ</span>
        </TouchButton>
      </form>

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe" : "text-sm font-semibold text-danger"}>
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
