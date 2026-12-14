"use client";

import React from "react";
import Image from "next/image";
import clsx from "clsx";
import type { BandOverview } from "@lumohub/family-shared";
import { BatteryRingGauge } from "@/app/(family)/binh-an/_components/BatteryRingGauge";

interface BandCompanionCardProps {
  band: BandOverview;
  onManageBands: () => void;
}

export function BandCompanionCard({
  band,
  onManageBands,
}: BandCompanionCardProps) {
  const lowBatt = band.battery_pct !== null && band.battery_pct < 20;
  const imgSrc =
    band.wear_mode === "chest_pendant"
      ? "/images/products/band-pendant.webp"
      : "/images/products/band-wrist.webp";
  const wearLabel =
    band.wear_mode === "chest_pendant" ? "Band đeo cổ" : "Band đeo tay";
  const dotCls = lowBatt
    ? "bg-warn-ink"
    : band.is_ble_connected
      ? "bg-safe-ink"
      : "bg-offline";

  return (
    <button
      type="button"
      onClick={onManageBands}
      aria-label={`Cài đặt LUMO Band của ${band.elder_name}`}
      className="lumo-pressable w-full py-3 first:pt-0 last:pb-0 flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
    >
      <Image
        src={imgSrc}
        alt={`LUMO Band (${wearLabel}) của ${band.elder_name}`}
        width={48}
        height={48}
        className="h-12 w-12 rounded-subcard bg-bg-muted object-cover shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span aria-hidden="true" className={clsx("h-2 w-2 rounded-full shrink-0", dotCls)} />
          <p className="text-sm sm:text-[15px] font-bold text-ink truncate">{band.elder_name}</p>
        </div>
        <p className="text-xs text-ink-secondary truncate tabular-nums">
          {wearLabel} · {band.steps_today.toLocaleString("vi-VN")} bước
          {lowBatt ? " · Pin yếu" : ""}
        </p>
      </div>
      <BatteryRingGauge
        pct={band.battery_pct}
        size={44}
        label={`Mức pin LUMO Band ${band.elder_name}`}
      />
    </button>
  );
}

