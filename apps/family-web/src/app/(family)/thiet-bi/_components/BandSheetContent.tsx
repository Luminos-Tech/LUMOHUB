"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import {
  type BandOverview,
  BandPairRequestSchema,
  type ElderRead,
  parseBandQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { NearFieldBandBanner } from "@/app/(family)/thiet-bi/_components/NearFieldBandBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface BandSheetContentProps {
  hubId: number | null;
  bands: BandOverview[];
  elders: ElderRead[];
  onChanged: () => Promise<void>;
}

export function BandSheetContent({
  hubId,
  bands,
  elders,
  onChanged,
}: BandSheetContentProps) {
  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [macInput, setMacInput] = useState("");
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const occupiedSlots = useMemo(() => bands.map((b) => b.slot_index), [bands]);

  if (!hubId) {
    return (
      <div className="lumo-subcard p-4 text-sm text-ink-secondary">
        Hãy ghép nối LUMO Hub v2 trước khi thêm vòng đeo LUMO Band v2.
      </div>
    );
  }

  const handlePairBand = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanMac = parseBandQrPayload(macInput) ?? macInput.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: cleanMac,
      wear_mode: wearMode,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Địa chỉ MAC vòng đeo chưa đúng." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      setMacInput("");
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Band v2 vào khe ${slotIndex}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể ghép vòng đeo." });
    } finally {
      setBusy(false);
    }
  };

  const handlePatchBand = async (bandId: number, patch: { wear_mode?: WearMode; elder_profile_id?: number | null }) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.patchBand(bandId, patch);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã cập nhật thiết lập vòng đeo." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa cập nhật được vòng đeo." });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBand = async (bandId: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.deleteBand(bandId);
      setConfirmRemoveId(null);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã gỡ vòng đeo khỏi Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được vòng đeo." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3.5">
        <Image
          src="/images/products/band-wrist.webp"
          alt="Vòng đeo tay và mặt dây chuyền LUMO Band v2 không nút bấm"
          width={64}
          height={64}
          className="h-16 w-16 rounded-subcard border border-border object-cover bg-surface-elevated shrink-0"
        />
        <p className="text-sm text-ink-secondary">
          Vòng đeo không nút bấm tránh cấn khi ngủ, hỗ trợ tối đa 2 vòng trên mỗi Hub.
        </p>
      </div>

      <NearFieldBandBanner
        hubId={hubId}
        occupiedSlots={occupiedSlots}
        onPaired={onChanged}
        onFeedback={setFeedback}
      />

      {bands.map((b) => (
        <div key={b.id} className="lumo-subcard p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Image
                src={
                  b.wear_mode === "chest_pendant"
                    ? "/images/products/band-pendant.webp"
                    : "/images/products/band-wrist.webp"
                }
                alt={`Vòng đeo khe ${b.slot_index} của ${b.elder_name}`}
                width={44}
                height={44}
                className="h-11 w-11 rounded-btn border border-border bg-surface object-cover shrink-0"
              />
              <span className="text-sm font-bold text-ink truncate">
                Khe {b.slot_index} · {b.elder_name} · Pin {b.battery_pct ?? "--"}%
                {b.ble_mac ? ` (${b.ble_mac.slice(-5)})` : ""}
              </span>
            </div>
            <StatusBadge
              tone={b.is_ble_connected ? "safe" : "offline"}
              label={b.is_ble_connected ? "BLE kết nối" : "Chưa kết nối BLE"}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Chọn kiểu đeo khe ${b.slot_index}`}
              value={b.wear_mode}
              disabled={busy}
              onChange={(e) => void handlePatchBand(b.id, { wear_mode: e.target.value as WearMode })}
              className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink"
            >
              <option value="wrist_band">Đeo cổ tay</option>
              <option value="chest_pendant">Dây chuyền đeo cổ</option>
            </select>
            {elders.length > 0 ? (
              <select
                aria-label={`Gán người đeo khe ${b.slot_index}`}
                value={b.elder_profile_id ? String(b.elder_profile_id) : ""}
                disabled={busy}
                onChange={(e) => {
                  const raw = e.target.value;
                  void handlePatchBand(b.id, { elder_profile_id: raw ? Number(raw) : null });
                }}
                className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink"
              >
                <option value="">Chưa gán ba/mẹ (Bỏ gán)</option>
                {elders.map((el) => (
                  <option key={el.id} value={String(el.id)}>{el.display_name}</option>
                ))}
              </select>
            ) : null}
            {confirmRemoveId === b.id ? (
              <div className="flex items-center gap-2">
                <TouchButton variant="danger" loading={busy} onClick={() => void handleRemoveBand(b.id)}>
                  Xác nhận gỡ
                </TouchButton>
                <TouchButton variant="ghost" onClick={() => setConfirmRemoveId(null)}>
                  Hủy
                </TouchButton>
              </div>
            ) : (
              <TouchButton variant="ghost" disabled={busy} onClick={() => setConfirmRemoveId(b.id)}>
                <span className="text-danger">Gỡ vòng</span>
              </TouchButton>
            )}
          </div>
        </div>
      ))}

      {bands.length < 2 ? (
        <form onSubmit={(e) => void handlePairBand(e)} className="space-y-3 pt-2 border-t border-border">
          <p className="text-sm font-bold text-ink">Ghép vòng Band v2 mới</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <select
              aria-label="Chọn khe Band"
              value={slotIndex}
              onChange={(e) => setSlotIndex(Number(e.target.value) as 1 | 2)}
              className="min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm font-semibold text-ink"
            >
              <option value={1}>Khe Band 1</option>
              <option value={2}>Khe Band 2</option>
            </select>
            <select
              aria-label="Kiểu đeo mặc định"
              value={wearMode}
              onChange={(e) => setWearMode(e.target.value as WearMode)}
              className="min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm font-semibold text-ink"
            >
              <option value="wrist_band">Đeo cổ tay</option>
              <option value="chest_pendant">Dây chuyền đeo cổ</option>
            </select>
          </div>
          <input
            type="text"
            required
            aria-label="Mã MAC hoặc QR LUMOBAND"
            value={macInput}
            onChange={(e) => setMacInput(e.target.value)}
            placeholder="LUMOBAND:AA:BB:CC:DD:EE:01"
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          />
          <TouchButton type="submit" fullWidth loading={busy}>
            Ghép vòng đeo vào Hub
          </TouchButton>
        </form>
      ) : null}

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe" : "text-sm font-semibold text-danger"}>
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
