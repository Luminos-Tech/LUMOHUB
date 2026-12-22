"use client";

import React from "react";
import { Settings } from "lucide-react";
import type { BandOverview } from "@lumohub/family-shared";
import { DeviceAvatarBadge, type DevicePresenceStatus } from "@/components/ui/DeviceAvatarBadge";
import { IconActionButton } from "@/components/ui/SettingsList";
import { BatteryRingBadge } from "@/app/(family)/binh-an/_components/BatteryRingBadge";
import { formatOfflineElapsedVi } from "@lumohub/family-shared";

interface BandCompanionCardProps {
  band: BandOverview;
  hubOnline: boolean;
  hubLastHeartbeatAt?: string | null;
  activeIncidentType?: string | null;
  nowMs: number;
  showSettingsButton?: boolean;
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
  showSettingsButton = false,
  onManageBands,
}: BandCompanionCardProps) {
  const lowBatt = band.battery_pct !== null && band.battery_pct < 20;
  const imgSrc =
    band.wear_mode === "chest_pendant"
      ? "/images/products/band-pendant.webp"
      : "/images/products/band-wrist.webp";
  const wearLabel = band.wear_mode === "chest_pendant" ? "Đeo cổ" : "Đeo tay";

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
    <div className="py-3.5 last:pb-0 flex items-start gap-3">
      <button
        type="button"
        onClick={onManageBands}
        aria-label={`Cài đặt LUMO Band của ${band.elder_name}`}
        className="lumo-pressable min-w-0 flex-1 flex items-start gap-3 text-left hover:opacity-85 transition-opacity"
      >
        <DeviceAvatarBadge
          src={imgSrc}
          alt={`LUMO Band (${wearLabel}) của ${band.elder_name}`}
          status={presence}
          offlineLabel={offlineLabel}
          dimmed={presence === "offline"}
          size={68}
        />
        <div className="min-w-0 flex-1 space-y-1 pt-0.5">
          <p className="text-sm sm:text-[15px] font-bold text-ink truncate leading-snug">LUMO Band</p>
          <p className="text-xs font-medium text-ink-secondary truncate">
            {band.elder_name} · {wearLabel}
          </p>
          <p className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
            {band.steps_today.toLocaleString("vi-VN")} bước
            {lowBatt ? <span className="font-semibold text-danger-ink"> · Pin yếu</span> : null}
          </p>
        </div>
      </button>

      <div className="flex flex-col items-end gap-1.5 shrink-0">
        {showSettingsButton ? (
          <IconActionButton label="Cài đặt LUMO Band" onClick={onManageBands}>
            <Settings aria-hidden="true" className="h-4 w-4" />
          </IconActionButton>
        ) : null}
        <BatteryRingBadge
          pct={band.battery_pct}
          size={38}
          label={`Mức pin LUMO Band ${band.elder_name}`}
        />
      </div>
    </div>
  );
}
