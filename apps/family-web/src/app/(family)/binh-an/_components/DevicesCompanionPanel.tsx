"use client";

import { useNowTick } from "@/hooks/useNowTick";
import React from "react";
import Image from "next/image";
import { FamilyLink } from "@/components/layout/FamilyLink";
import {
  Battery,
  Cpu,
  MessageSquareHeart,
  QrCode,
  Settings,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { isHubHeartbeatStale, type OverviewResponse, formatOfflineElapsedVi, formatTimeHHMM, wifiSignalLabelVi } from "@lumohub/family-shared";
import { DeviceAvatarBadge, type DevicePresenceStatus } from "@/components/ui/DeviceAvatarBadge";
import { IconActionButton } from "@/components/ui/SettingsList";
import { TouchButton } from "@/components/ui/TouchButton";
import { BandCompanionCard } from "@/app/(family)/binh-an/_components/BandCompanionCard";

interface DevicesCompanionPanelProps {
  overview: OverviewResponse;
  onSpeakClick: () => void;
  onOpenHubSheet: () => void;
  onManageBands: () => void;
}

export function DevicesCompanionPanel({
  overview,
  onSpeakClick,
  onOpenHubSheet,
  onManageBands,
}: DevicesCompanionPanelProps) {
  const nowMs = useNowTick();

  const hub = overview.hub;
  const bands = overview.bands;
  const tz = overview.household.timezone;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));

  const hubImageSrc = !hub
    ? "/images/products/setup-qr-pairing.webp"
    : overview.active_incident?.status === "open"
      ? "/images/products/hub-halo-red.webp"
      : overview.active_incident?.status === "checking" || !hub.is_charging_ac || !overview.today_checkin
        ? "/images/products/hub-halo-amber.webp"
        : "/images/products/hub-front-hero.webp";

  const hubPresence: DevicePresenceStatus = overview.active_incident
    ? "alert"
    : hubOnline
      ? "online"
      : "offline";
  const hubOfflineLabel = !hubOnline && hub
    ? formatOfflineElapsedVi(hub.last_heartbeat_at, nowMs)
    : null;

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink truncate">Thiết bị tại nhà</h2>
        </div>
        <span className="text-xs font-semibold text-ink-muted tabular-nums shrink-0 whitespace-nowrap">
          {hub ? `1 Hub · ${bands.length}/2 Band` : "Chưa ghép"}
        </span>
      </div>

      {hub ? (
        <div className="pt-3.5 border-t border-border">
          <div className="flex items-start gap-3">
            <DeviceAvatarBadge
              src={hubImageSrc}
              alt="Thiết bị LUMO Hub đặt tại nhà ba mẹ"
              status={hubPresence}
              offlineLabel={hubOfflineLabel}
              dimmed={!hubOnline}
              size={68}
            />
            <div className="min-w-0 flex-1 space-y-1 pt-0.5">
              <p className="text-sm sm:text-[15px] font-bold text-ink truncate leading-snug">LUMO Hub</p>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs tabular-nums">
                {hubOnline ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-safe-ink whitespace-nowrap">
                    <Wifi aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink shrink-0" />
                    <span>{wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-ink-muted whitespace-nowrap">
                    <WifiOff aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                    <span>Mất tín hiệu</span>
                  </span>
                )}
                {hub.last_heartbeat_at ? (
                  <span className="text-ink-muted whitespace-nowrap">· {formatTimeHHMM(hub.last_heartbeat_at, tz)}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                {hub.is_charging_ac ? (
                  <span className="inline-flex items-center gap-1 text-safe-ink font-medium whitespace-nowrap">
                    <Zap aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span>Cắm điện{hub.battery_pct !== null ? ` · ${hub.battery_pct}%` : ""}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-ink-secondary font-medium whitespace-nowrap">
                    <Battery aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span>{hub.battery_pct !== null ? `Pin ${hub.battery_pct}%` : "Dùng pin"}</span>
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <IconActionButton label="Cài đặt LUMO Hub" onClick={onOpenHubSheet}>
                <Settings aria-hidden="true" className="h-4 w-4" />
              </IconActionButton>
              <TouchButton
                variant="warm"
                size="sm"
                className="min-h-[44px] px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                onClick={onSpeakClick}
              >
                <MessageSquareHeart aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span>Nói qua Hub</span>
              </TouchButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="pt-3.5 border-t border-border space-y-3">
          <div className="flex items-center gap-3">
            <Image
              src="/images/products/setup-qr-pairing.webp"
              alt="Mặt đáy LUMO Hub có mã QR ghép nối"
              width={56}
              height={56}
              className="h-14 w-14 rounded-[16px] bg-bg-muted object-cover shrink-0"
            />
            <p className="text-xs sm:text-sm text-ink-secondary flex-1 leading-relaxed">
              Quét mã QR dưới đáy LUMO Hub để kết nối.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <FamilyLink
              href="/quet-ma"
              className="lumo-pressable min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-btn bg-accent px-3 text-xs sm:text-sm font-semibold text-on-accent hover:bg-accent-hover whitespace-nowrap"
            >
              <QrCode aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Quét mã QR</span>
            </FamilyLink>
            <TouchButton variant="secondary" size="sm" className="min-h-[44px] whitespace-nowrap" onClick={onOpenHubSheet}>
              Nhập mã
            </TouchButton>
          </div>
        </div>
      )}

      {hub ? (
        <div className="border-t border-border divide-y divide-border">
          {bands.length > 0 ? (
            bands.map((band, idx) => (
              <BandCompanionCard
                key={band.id}
                band={band}
                hubOnline={hubOnline}
                hubLastHeartbeatAt={hub.last_heartbeat_at}
                activeIncidentType={overview.active_incident?.incident_type}
                nowMs={nowMs}
                showSettingsButton={idx === 0}
                onManageBands={onManageBands}
              />
            ))
          ) : (
            <div className="pt-3.5 flex items-start gap-3">
              <DeviceAvatarBadge
                src="/images/products/band-wrist.webp"
                alt="LUMO Band chưa ghép"
                status="offline"
                dimmed
                size={68}
              />
              <button
                type="button"
                onClick={onManageBands}
                className="min-w-0 flex-1 space-y-1 pt-0.5 text-left hover:opacity-85 transition-opacity"
              >
                <p className="text-sm sm:text-[15px] font-bold text-ink truncate leading-snug">LUMO Band</p>
                <p className="text-xs text-ink-muted">Chưa ghép vòng đeo</p>
              </button>
              <IconActionButton label="Cài đặt LUMO Band" onClick={onManageBands}>
                <Settings aria-hidden="true" className="h-4 w-4" />
              </IconActionButton>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

