"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { Battery, Check, Plus, Trash2 } from "lucide-react";
import {
  type BandOverview,
  BandPairRequestSchema,
  type ElderRead,
  parseBandQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { NearFieldBandBanner } from "@/app/(family)/thiet-bi/_components/NearFieldBandBanner";
import { DeviceAvatarBadge } from "@/components/ui/DeviceAvatarBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface BandSheetContentProps {
  hubId: number | null;
  bands: BandOverview[];
  elders: ElderRead[];
  onChanged: () => Promise<void>;
}

const WEAR_MODES: { value: WearMode; label: string }[] = [
  { value: "wrist_band", label: "Đeo tay" },
  { value: "chest_pendant", label: "Đeo cổ" },
];

type SwitchOpt<T> = { value: T; label: string; disabled?: boolean };
function PillSwitch<T extends string | number>(p: { options: SwitchOpt<T>[]; value: T; disabled?: boolean; label?: string; inset?: boolean; onSelect: (v: T) => void }) {
  return (
    <div
      role="group"
      aria-label={p.label}
      className={clsx(
        "p-1 rounded-full grid grid-cols-2 gap-1",
        p.inset ? "bg-surface border border-border" : "bg-bg-muted"
      )}
    >
      {p.options.map((opt) => {
        const active = p.value === opt.value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            disabled={p.disabled || opt.disabled}
            onClick={() => !active && p.onSelect(opt.value)}
            className={clsx(
              "lumo-pressable min-h-[34px] rounded-full text-xs sm:text-sm font-semibold transition disabled:opacity-45",
              active ? "bg-accent text-on-accent shadow-sm" : "text-ink-secondary hover:text-ink"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function BandSheetContent({ hubId, bands, elders, onChanged }: BandSheetContentProps) {
  const occupiedSlots = useMemo(() => bands.map((b) => b.slot_index), [bands]);
  const [slotIndex, setSlotIndex] = useState<1 | 2>(() => (occupiedSlots.includes(1) && !occupiedSlots.includes(2) ? 2 : 1));
  const [macInput, setMacInput] = useState("");
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [showPairForm, setShowPairForm] = useState(bands.length === 0);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    setSlotIndex((cur) => (occupiedSlots.includes(cur) ? (occupiedSlots.includes(1) && !occupiedSlots.includes(2) ? 2 : 1) : cur));
  }, [occupiedSlots]);

  useEffect(() => {
    if (bands.length === 0) setShowPairForm(true);
  }, [bands.length]);

  if (!hubId) {
    return <p className="py-2 text-sm text-ink-secondary">Hãy ghép nối LUMO Hub trước khi thêm LUMO Band cho ba mẹ.</p>;
  }

  const handlePairBand = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanMac = parseBandQrPayload(macInput) ?? macInput.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({ slot_index: slotIndex, ble_mac: cleanMac, wear_mode: wearMode });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mã LUMO Band chưa đúng." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      setMacInput("");
      setShowPairForm(false);
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã ghép Band ${slotIndex} vào LUMO Hub.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể ghép LUMO Band." });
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
      setFeedback({ type: "ok", msg: "Đã cập nhật thiết lập LUMO Band." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa cập nhật được LUMO Band." });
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
      setFeedback({ type: "ok", msg: "Đã gỡ LUMO Band khỏi Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Band." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {bands.length === 0 ? (
        <div className="pb-3 border-b border-border flex items-center gap-3">
          <Image src="/images/products/band-wrist.webp" alt="LUMO Band" width={48} height={48} className="h-12 w-12 rounded-[14px] object-cover bg-surface shrink-0" />
          <p className="text-xs sm:text-sm text-ink-secondary">Kết nối tối đa 2 Band cho ba và mẹ.</p>
        </div>
      ) : null}

      <NearFieldBandBanner hubId={hubId} occupiedSlots={occupiedSlots} onPaired={onChanged} onFeedback={setFeedback} />

      {bands.length > 0 ? (
        <div className="space-y-3">
          {bands.map((b) => (
            <div key={b.id} className="rounded-2xl bg-bg-muted/55 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <DeviceAvatarBadge
                    src={b.wear_mode === "chest_pendant" ? "/images/products/band-pendant.webp" : "/images/products/band-wrist.webp"}
                    alt={`LUMO Band của ${b.elder_name}`}
                    status={b.is_ble_connected ? "online" : "offline"}
                    dimmed={!b.is_ble_connected}
                    size={46}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-ink truncate">{b.elder_name || "Chưa gán"}</span>
                      <span className="inline-flex items-center rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink-secondary shrink-0">
                        Band {b.slot_index}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-ink-secondary tabular-nums flex items-center gap-1 mt-0.5">
                      <Battery aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                      <span>Pin {b.battery_pct ?? "--"}% · {b.is_ble_connected ? "Đang kết nối" : "Chưa kết nối"}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Gỡ Band ${b.slot_index}`}
                  onClick={() => setConfirmRemoveId(confirmRemoveId === b.id ? null : b.id)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full text-danger-ink hover:bg-danger-soft/70 shrink-0 disabled:opacity-45"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              {confirmRemoveId === b.id ? (
                <div className="bg-danger-soft rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-danger-ink">Gỡ Band {b.slot_index}?</span>
                  <div className="flex items-center gap-1.5">
                    <TouchButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmRemoveId(null)}>Hủy</TouchButton>
                    <TouchButton size="sm" variant="danger" loading={busy} onClick={() => void handleRemoveBand(b.id)}>Gỡ</TouchButton>
                  </div>
                </div>
              ) : null}

              <PillSwitch
                inset
                label={`Kiểu đeo Band ${b.slot_index}`}
                options={WEAR_MODES}
                value={b.wear_mode}
                disabled={busy}
                onSelect={(wm) => void handlePatchBand(b.id, { wear_mode: wm })}
              />

              {elders.length > 0 && elders.length <= 4 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-ink-muted mr-0.5">Người đeo:</span>
                  {elders.map((el) => {
                    const active = b.elder_profile_id === el.id;
                    const takenByOther = bands.some((o) => o.id !== b.id && o.elder_profile_id === el.id);
                    return (
                      <button
                        key={el.id}
                        type="button"
                        disabled={busy || takenByOther}
                        onClick={() => void handlePatchBand(b.id, { elder_profile_id: active ? null : el.id })}
                        className={clsx(
                          "lumo-pressable min-h-[32px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45",
                          active ? "bg-accent-soft text-accent-ink" : "bg-surface border border-border text-ink-secondary hover:text-ink"
                        )}
                      >
                        {active ? <Check aria-hidden="true" className="h-3 w-3 shrink-0" /> : null}
                        <span>{el.display_name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : elders.length > 4 ? (
                <select
                  aria-label={`Gán người đeo Band ${b.slot_index}`}
                  value={b.elder_profile_id ? String(b.elder_profile_id) : ""}
                  disabled={busy}
                  onChange={(e) => void handlePatchBand(b.id, { elder_profile_id: e.target.value ? Number(e.target.value) : null })}
                  className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-ink"
                >
                  <option value="">Chưa gán ba/mẹ (Bỏ gán)</option>
                  {elders.map((el) => (
                    <option key={el.id} value={String(el.id)}>{el.display_name}</option>
                  ))}
                </select>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {bands.length < 2 ? (
        bands.length === 1 && !showPairForm ? (
          <div className="pt-3 border-t border-border">
            <button
              type="button"
              onClick={() => setShowPairForm(true)}
              className="lumo-pressable w-full min-h-[42px] rounded-full bg-bg-muted hover:bg-accent-soft px-4 py-2 text-sm font-semibold text-accent-ink inline-flex items-center justify-center gap-2"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>Ghép Band 2</span>
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handlePairBand(e)} className={clsx("space-y-3", bands.length > 0 && "pt-3 border-t border-border")}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-ink">Ghép Band</p>
              {bands.length > 0 ? (
                <button type="button" onClick={() => setShowPairForm(false)} className="text-xs font-semibold text-ink-muted hover:text-ink">Thu gọn</button>
              ) : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <PillSwitch
                label="Chọn vị trí LUMO Band"
                value={slotIndex}
                onSelect={setSlotIndex}
                options={([1, 2] as const).map((slot) => ({ value: slot, label: `Band ${slot}`, disabled: occupiedSlots.includes(slot) }))}
              />
              <PillSwitch label="Kiểu đeo mặc định" value={wearMode} onSelect={setWearMode} options={WEAR_MODES} />
            </div>
            <input
              type="text"
              required
              aria-label="Mã Band"
              value={macInput}
              onChange={(e) => setMacInput(e.target.value)}
              placeholder="Mã trên Band"
              className="w-full min-h-[42px] rounded-xl border border-border bg-surface px-3.5 text-sm text-ink"
            />
            <TouchButton type="submit" fullWidth loading={busy}>{`Ghép Band ${slotIndex}`}</TouchButton>
          </form>
        )
      ) : null}

      {feedback ? (
        <p role="status" className={clsx("rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold", feedback.type === "ok" ? "bg-safe-soft text-safe-ink" : "bg-danger-soft text-danger-ink")}>
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
