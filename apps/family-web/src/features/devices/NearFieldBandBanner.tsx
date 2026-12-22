"use client";

import React, { useEffect, useState } from "react";
import { BluetoothSearching, Link2, X } from "lucide-react";
import { BandPairRequestSchema, type WearMode } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/stores/family-store";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface NearFieldBandBannerProps {
  hubId: number;
  occupiedSlots: number[];
  embedded?: boolean;
  onPaired: () => Promise<void>;
  onError: (msg: string | null) => void;
}

export function NearFieldBandBanner({
  hubId,
  occupiedSlots,
  embedded = false,
  onPaired,
  onError,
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

  if (!discovery || discovery.hub_id !== hubId) return null;

  const handleOneTapPair = async () => {
    onError(null);
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: discovery.ble_mac.trim().toUpperCase(),
      wear_mode: wearMode,
    });
    if (!parsed.success) {
      onError(parsed.error.issues[0]?.message ?? "Thông tin LUMO Band phát hiện chưa hợp lệ.");
      return;
    }

    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      clearDiscovery();
      await onPaired();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Chưa ghép được LUMO Band ở gần.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={
        embedded
          ? "pb-3.5 space-y-2.5"
          : "rounded-subcard border border-accent/35 bg-accent-soft/45 p-4 space-y-3"
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <BluetoothSearching aria-hidden="true" className="h-5 w-5 text-accent-ink shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-ink">Phát hiện LUMO Band mới ở gần Hub</p>
              <StatusBadge tone="accent" label="Gần Hub" pulse />
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              {discovery.device_name || "LUMO Band"} · Sẵn sàng ghép nối 1 chạm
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
          aria-label="Chọn vị trí LUMO Band vừa phát hiện"
          value={slotIndex}
          disabled={busy}
          onChange={(e) => setSlotIndex(Number(e.target.value) === 2 ? 2 : 1)}
          className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink"
        >
          <option value={1}>Band 1</option>
          <option value={2}>Band 2</option>
        </select>

        <select
          aria-label="Chọn kiểu đeo cho LUMO Band vừa phát hiện"
          value={wearMode}
          disabled={busy}
          onChange={(e) => setWearMode(e.target.value as WearMode)}
          className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink"
        >
          <option value="wrist_band">Đeo tay</option>
          <option value="chest_pendant">Đeo cổ</option>
        </select>

        <TouchButton variant="primary" loading={busy} onClick={() => void handleOneTapPair()}>
          <Link2 aria-hidden="true" className="h-4 w-4" />
          <span>Ghép nối 1 chạm</span>
        </TouchButton>
      </div>
    </div>
  );
}
