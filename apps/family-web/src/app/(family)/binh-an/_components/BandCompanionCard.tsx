"use client";

import React from "react";
import type { BandOverview } from "@lumohub/family-shared";
import { DeviceAvatarBadge, type DevicePresenceStatus } from "@/components/ui/DeviceAvatarBadge";
import { BatteryRingGauge } from "@/app/(family)/binh-an/_components/BatteryRingGauge";
import { formatOfflineElapsedVi } from "@/lib/format";

interface BandCompanionCardProps {
  band: BandOverview;
  hubOnline: boolean;
  hubLastHeartbeatAt?: string | null;
  activeIncidentType?: string | null;
  nowMs: number;
  onManageBands: () => void;
}

const BAND_INCIDENT_TYPES = new Set([
  "critical_fall",
  "soft_fall",
  "sos_button",
  "band_battery_low",
]);

export function BandCompanionCard({
  band,
  hubOnline,
  hubLastHeartbeatAt,
  activeIncidentType,
  nowMs,
  onManageBands,
}: BandCompanionCardProps) {
  const lowBatt = band.battery_pct !== null && band.battery_pct < 20;
  const imgSrc =
    band.wear_mode === "chest_pendant"
      ? "/images/products/band-pendant.webp"
      : "/images/products/band-wrist.webp";
  const wearLabel =
    band.wear_mode === "chest_pendant" ? "Band đeo cổ" : "Band đeo tay";

  const hasAlert =
    band.safety_status === "battery_low" ||
    lowBatt ||
    BAND_INCIDENT_TYPES.has(activeIncidentType ?? "");

  const presence: DevicePresenceStatus = hasAlert
    ? "alert"
    : hubOnline && band.is_ble_connected
      ? "online"
      : "offline";

  const offlineLabel =
    presence === "offline" && !hubOnline
      ? formatOfflineElapsedVi(hubLastHeartbeatAt, nowMs)
      : null;

  return (
    <button
      type="button"
      onClick={onManageBands}
      aria-label={`Cài đặt LUMO Band của ${band.elder_name}`}
      className="lumo-pressable w-full py-3 first:pt-0 last:pb-0 flex items-center gap-3.5 text-left hover:opacity-85 transition-opacity"
    >
      <DeviceAvatarBadge
        src={imgSrc}
        alt={`LUMO Band (${wearLabel}) của ${band.elder_name}`}
        status={presence}
        offlineLabel={offlineLabel}
        dimmed={presence === "offline"}
        size={64}
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm sm:text-[15px] font-bold text-ink truncate">{band.elder_name}</p>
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

