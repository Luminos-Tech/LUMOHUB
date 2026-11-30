"use client";

import React, { useEffect, useState } from "react";
import { BluetoothSearching, Link2, X } from "lucide-react";
import { BandPairRequestSchema, type WearMode } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface NearFieldBandBannerProps {
  hubId: number;
  occupiedSlots: number[];
  onPaired: () => Promise<void>;
  onFeedback: (feedback: { type: "ok" | "err"; msg: string }) => void;
}

export function NearFieldBandBanner({
  hubId,
  occupiedSlots,
  onPaired,
  onFeedback,
}: NearFieldBandBannerProps) {
  const discovery = useFamilyStore((s) => s.recentBandDiscovery);
  const clearDiscovery = useFamilyStore((s) => s.clearBandDiscovery);

  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!discovery) return;
    if (discovery.suggested_slot === 2 || (occupiedSlots.includes(1) && !occupiedSlots.includes(2))) {
      setSlotIndex(2);
    } else {
      setSlotIndex(1);
    }
  }, [discovery, occupiedSlots]);

  if (!discovery || discovery.hub_id !== hubId) {
    return null;
  }

  const rssiText =
    discovery.rssi_dbm !== null && discovery.rssi_dbm !== undefined
      ? `RSSI ${discovery.rssi_dbm} dBm`
      : "Tín hiệu ở gần";

  const handleOneTapPair = async () => {
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: discovery.ble_mac.trim().toUpperCase(),
      wear_mode: wearMode,
    });
    if (!parsed.success) {
      onFeedback({
        type: "err",
        msg: parsed.error.issues[0]?.message ?? "Thông tin vòng đeo phát hiện chưa hợp lệ.",
      });
      return;
    }

    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      clearDiscovery();
      await onPaired();
      onFeedback({
        type: "ok",
        msg: `Đã ghép nhanh ${discovery.device_name || "LUMO Band"} (${parsed.data.ble_mac}) vào khe ${slotIndex}.`,
      });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa ghép được vòng đeo ở gần.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-subcard border border-accent/40 bg-accent-soft/45 p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <BluetoothSearching aria-hidden="true" className="h-5 w-5 text-accent shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-ink">
                Phát hiện LUMO Band ở gần ({rssiText})
              </p>
              <StatusBadge tone="accent" label="Gần Hub" pulse />
            </div>
            <p className="text-xs text-ink-secondary font-mono tabular-nums mt-0.5">
              {discovery.device_name || "LUMO Band v2"} · MAC {discovery.ble_mac}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Ẩn thông báo tìm thấy Band"
          onClick={clearDiscovery}
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-btn text-ink-secondary hover:bg-surface/70"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Chọn khe cho Band vừa phát hiện"
          value={slotIndex}
          disabled={busy}
          onChange={(e) => setSlotIndex(Number(e.target.value) === 2 ? 2 : 1)}
          className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink"
        >
          <option value={1}>Khe 1</option>
          <option value={2}>Khe 2</option>
        </select>

        <select
          aria-label="Chọn kiểu đeo cho Band vừa phát hiện"
          value={wearMode}
          disabled={busy}
          onChange={(e) => setWearMode(e.target.value as WearMode)}
          className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink"
        >
          <option value="wrist_band">Đeo cổ tay</option>
          <option value="chest_pendant">Dây chuyền đeo cổ</option>
        </select>

        <TouchButton variant="primary" loading={busy} onClick={() => void handleOneTapPair()}>
          <Link2 aria-hidden="true" className="h-4 w-4" />
          <span>Ghép nối 1 chạm</span>
        </TouchButton>
      </div>
    </div>
  );
}
