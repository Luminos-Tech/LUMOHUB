"use client";

import React, { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ElderCreateSchema, ElderPatchSchema, type ElderRead } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { mobilityGroupLabelVi } from "@/lib/format";
import { TouchButton } from "@/components/ui/TouchButton";

interface EldersSheetContentProps {
  householdId: number;
  elders: ElderRead[];
  onChanged: () => Promise<void>;
}

type MobilityGroup = "independent" | "rehab" | "assisted";

const MOBILITY_OPTIONS: Array<{ value: MobilityGroup; label: string }> = [
  { value: "independent", label: "Tự đi lại vững" },
  { value: "rehab", label: "Đang phục hồi vận động" },
  { value: "assisted", label: "Cần hỗ trợ đi lại" },
];

export function EldersSheetContent({
  householdId,
  elders,
  onChanged,
}: EldersSheetContentProps) {
  const [elderName, setElderName] = useState("");
  const [elderPhone, setElderPhone] = useState("");
  const [mobility, setMobility] = useState<MobilityGroup>("independent");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editMobility, setEditMobility] = useState<MobilityGroup>("independent");

  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleAddElder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = ElderCreateSchema.safeParse({
      display_name: elderName,
      phone: elderPhone.trim() || null,
      mobility_group: mobility,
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
      setMobility("independent");
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã thêm hồ sơ ba mẹ." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới thêm được hồ sơ." });
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (el: ElderRead) => {
    setConfirmId(null);
    setEditingId(el.id);
    setEditName(el.display_name);
    setEditPhone(el.phone ?? "");
    setEditMobility(el.mobility_group ?? "independent");
  };

  const handleSaveEdit = async (elderId: number) => {
    setFeedback(null);
    const parsed = ElderPatchSchema.safeParse({
      display_name: editName.trim(),
      phone: editPhone.trim() || null,
      mobility_group: editMobility,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchElder(elderId, parsed.data);
      setEditingId(null);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã cập nhật hồ sơ ba mẹ." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới sửa được hồ sơ." });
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
        Lưu tên gọi, số điện thoại gọi nhanh 1 chạm và mức độ vận động của ba mẹ.
      </p>

      {elders.length > 0 ? (
        <ul className="divide-y divide-border rounded-subcard border border-border bg-surface-elevated px-3.5">
          {elders.map((el) => (
            <li key={el.id} className="py-3 space-y-2.5 text-sm">
              {editingId === el.id ? (
                <div className="space-y-2.5">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      aria-label="Sửa tên ba mẹ"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full min-h-[40px] rounded-btn border border-border bg-surface px-3 text-sm text-ink"
                    />
                    <input
                      type="tel"
                      aria-label="Sửa số điện thoại ba mẹ"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="SĐT (090...)"
                      className="w-full min-h-[40px] rounded-btn border border-border bg-surface px-3 text-sm tabular-nums text-ink"
                    />
                  </div>
                  <select
                    aria-label="Mức độ vận động"
                    value={editMobility}
                    onChange={(e) => setEditMobility(e.target.value as MobilityGroup)}
                    className="w-full min-h-[40px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink"
                  >
                    {MOBILITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <div className="flex items-center justify-end gap-2">
                    <TouchButton size="sm" variant="ghost" onClick={() => setEditingId(null)}>Hủy</TouchButton>
                    <TouchButton size="sm" loading={busy} onClick={() => void handleSaveEdit(el.id)}>Lưu thay đổi</TouchButton>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {el.display_name} ·{" "}
                      <span className="tabular-nums text-ink-secondary">{el.phone || "Chưa có SĐT"}</span>
                    </p>
                    <p className="text-xs text-ink-muted">
                      {mobilityGroupLabelVi(el.mobility_group ?? "independent")}
                    </p>
                  </div>
                  {confirmId === el.id ? (
                    <div className="flex items-center gap-2">
                      <TouchButton size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Hủy</TouchButton>
                      <TouchButton size="sm" variant="danger" loading={busy} onClick={() => void handleDelete(el.id)}>
                        Xác nhận xóa
                      </TouchButton>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Sửa hồ sơ ${el.display_name}`}
                        disabled={busy}
                        onClick={() => startEdit(el)}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-btn text-accent-ink hover:bg-bg-muted"
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa hồ sơ ${el.display_name}`}
                        disabled={busy}
                        onClick={() => setConfirmId(el.id)}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-btn text-danger-ink hover:bg-danger-soft"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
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
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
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
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm tabular-nums text-ink"
            />
          </div>
        </div>
        <div>
          <label htmlFor="sheet-elder-mobility" className="block text-xs font-semibold text-ink-secondary mb-1">
            Mức độ vận động hàng ngày
          </label>
          <select
            id="sheet-elder-mobility"
            value={mobility}
            onChange={(e) => setMobility(e.target.value as MobilityGroup)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm font-semibold text-ink"
          >
            {MOBILITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <TouchButton type="submit" fullWidth loading={busy}>
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>Thêm hồ sơ ba mẹ</span>
        </TouchButton>
      </form>

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe-ink" : "text-sm font-semibold text-danger-ink"}>
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
