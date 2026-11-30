"use client";

import React from "react";
import Image from "next/image";
import { RefreshCw } from "lucide-react";
import type { BandOverview, WearMode } from "@lumohub/family-shared";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { BatteryRingGauge } from "@/app/(family)/binh-an/_components/BatteryRingGauge";

interface BandCompanionCardProps {
  band: BandOverview;
  busy: boolean;
  onToggleWearMode: (bandId: number, current: WearMode) => void;
  onManageBands: () => void;
}

export function BandCompanionCard({
  band,
  busy,
  onToggleWearMode,
  onManageBands,
}: BandCompanionCardProps) {
  const lowBatt = band.battery_pct !== null && band.battery_pct < 20;
  const badgeTone =
    band.safety_status === "battery_low" || lowBatt
      ? "warn"
      : band.is_ble_connected
        ? "safe"
        : "offline";
  const badgeText =
    band.safety_status === "battery_low" || lowBatt
      ? "Pin yếu"
      : band.is_ble_connected
        ? "BLE kết nối tốt"
        : "Chưa thấy BLE";
  const imgSrc =
    band.wear_mode === "chest_pendant"
      ? "/images/products/band-pendant.webp"
      : "/images/products/band-wrist.webp";
  const wearLabel =
    band.wear_mode === "chest_pendant" ? "Dây chuyền đeo cổ" : "Vòng cổ tay";
  const nextActionLabel =
    band.wear_mode === "chest_pendant" ? "Đổi sang Vòng tay" : "Đổi sang Đeo cổ";

  return (
    <div className="lumo-subcard p-3.5 space-y-2.5">
      <div className="flex items-center gap-3">
        <Image
          src={imgSrc}
          alt={`LUMO Band v2 ${wearLabel} của ${band.elder_name}`}
          width={48}
          height={48}
          className="h-12 w-12 rounded-subcard border border-border bg-surface object-cover shrink-0"
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm sm:text-[15px] font-bold text-ink truncate">{band.elder_name}</p>
          <p className="text-xs font-medium text-ink-secondary truncate">
            Khe {band.slot_index} · {wearLabel}
            {band.ble_mac ? ` · ${band.ble_mac.slice(-5)}` : ""}
          </p>
        </div>
        <BatteryRingGauge
          pct={band.battery_pct}
          size={44}
          label={`Mức pin vòng đeo ${band.elder_name}`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge tone={badgeTone} label={badgeText} />
        <span className="rounded-btn border border-border bg-surface px-2 py-0.5 text-[11px] sm:text-xs font-semibold text-ink-secondary tabular-nums">
          {band.steps_today.toLocaleString("vi-VN")} bước
        </span>
        <span className="rounded-btn border border-border bg-surface px-2 py-0.5 text-[11px] sm:text-xs font-semibold text-ink-secondary tabular-nums">
          {band.activity_minutes_today} phút vận động
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
        <TouchButton
          variant="secondary"
          size="sm"
          className="min-h-[40px] whitespace-nowrap"
          disabled={busy}
          loading={busy}
          onClick={() => onToggleWearMode(band.id, band.wear_mode)}
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 text-accent shrink-0" />
          <span>{nextActionLabel}</span>
        </TouchButton>
        <TouchButton
          variant="ghost"
          size="sm"
          className="min-h-[40px] border border-border/70 bg-surface/60 whitespace-nowrap"
          onClick={onManageBands}
        >
          Gán người đeo
        </TouchButton>
      </div>
    </div>
  );
}
