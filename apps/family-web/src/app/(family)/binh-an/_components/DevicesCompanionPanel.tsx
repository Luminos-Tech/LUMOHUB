"use client";

import { useNowTick } from "@/lib/use-now-tick";
import React, { useState } from "react";
import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";
import {
  Cpu,
  Plus,
  QrCode,
  SlidersHorizontal,
  Volume2,
  Watch,
  Wifi,
  WifiOff,
} from "lucide-react";
import { isHubHeartbeatStale, type OverviewResponse, type WearMode } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { BandCompanionCard } from "@/app/(family)/binh-an/_components/BandCompanionCard";

interface DevicesCompanionPanelProps {
  overview: OverviewResponse;
  onOpenHubSheet: () => void;
  onManageBands: () => void;
  onHardwareChanged: () => Promise<void>;
}

export function DevicesCompanionPanel({
  overview,
  onOpenHubSheet,
  onManageBands,
  onHardwareChanged,
}: DevicesCompanionPanelProps) {
  const nowMs = useNowTick();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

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

  const handleSelfTest = async () => {
    if (!hub) return;
    setBusyKey("self-test");
    setFeedback(null);
    try {
      await apiClient.selfTestHub(hub.id);
      setFeedback({ type: "ok", msg: "Đã gửi lệnh thử loa & đèn Halo." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Hub ngoại tuyến. Kiểm tra điện hoặc Wi-Fi.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleWearMode = async (bandId: number, currentMode: WearMode) => {
    const nextMode: WearMode = currentMode === "wrist_band" ? "chest_pendant" : "wrist_band";
    setBusyKey(`band-${bandId}`);
    setFeedback(null);
    try {
      await apiClient.patchBand(bandId, { wear_mode: nextMode });
      await onHardwareChanged();
      setFeedback({
        type: "ok",
        msg: nextMode === "chest_pendant" ? "Đã đổi sang Band đeo cổ." : "Đã đổi sang Band đeo tay.",
      });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới đổi được kiểu đeo." });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink truncate">Thiết bị tại nhà</h2>
        </div>
        <span className="text-xs font-semibold text-ink-muted tabular-nums shrink-0">
          {hub ? `1 Hub · ${bands.length}/2 Band` : "Chưa ghép"}
        </span>
      </div>

      {hub ? (
        <div className="pt-3.5 border-t border-border space-y-2.5">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 rounded-subcard bg-bg-muted overflow-hidden shrink-0">
              <Image
                src={hubImageSrc}
                alt="Thiết bị LUMO Hub đặt tại nhà ba mẹ"
                width={56}
                height={56}
                className={clsx("h-full w-full object-cover transition-opacity", !hubOnline && "opacity-75 grayscale-[25%]")}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm sm:text-[15px] font-bold text-ink">LUMO Hub</p>
                <StatusBadge tone={hubOnline ? "safe" : "offline"} label={hubOnline ? "Trực tuyến" : "Ngoại tuyến"} />
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                {hubOnline ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-safe-ink">
                    <Wifi aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink shrink-0" />
                    <span>{wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-ink-muted">
                    <WifiOff aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                    <span>Mất tín hiệu</span>
                  </span>
                )}
                {hub.last_heartbeat_at ? <span className="text-ink-muted">· {formatTimeHHMM(hub.last_heartbeat_at, tz)}</span> : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <TouchButton
              variant="secondary"
              size="sm"
              className="min-h-[40px] whitespace-nowrap"
              disabled={!hubOnline || busyKey === "self-test"}
              loading={busyKey === "self-test"}
              onClick={() => void handleSelfTest()}
            >
              <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink shrink-0" />
              <span>Thử Hub</span>
            </TouchButton>
            <TouchButton
              variant="secondary"
              size="sm"
              className="min-h-[40px] whitespace-nowrap"
              onClick={onOpenHubSheet}
            >
              <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>Cài đặt Hub</span>
            </TouchButton>
          </div>
        </div>
      ) : (
        <div className="pt-3.5 border-t border-border space-y-3">
          <div className="flex items-center gap-3">
            <Image
              src="/images/products/setup-qr-pairing.webp"
              alt="Mặt đáy LUMO Hub có mã QR ghép nối"
              width={52}
              height={52}
              className="h-12 w-12 rounded-subcard bg-bg-muted object-cover shrink-0"
            />
            <p className="text-xs sm:text-sm text-ink-secondary flex-1 leading-relaxed">
              Quét mã QR dưới đáy LUMO Hub để kết nối.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/quet-ma"
              className="lumo-pressable min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-btn bg-accent px-3 text-xs sm:text-sm font-semibold text-on-accent hover:bg-accent-hover whitespace-nowrap"
            >
              <QrCode aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Quét mã QR</span>
            </Link>
            <TouchButton variant="secondary" size="sm" className="min-h-[40px] whitespace-nowrap" onClick={onOpenHubSheet}>
              Nhập mã
            </TouchButton>
          </div>
        </div>
      )}

      {hub ? (
        <div className="pt-3.5 border-t border-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              <Watch aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
              <span>LUMO Band · {bands.length}/2</span>
            </span>
            {bands.length > 0 ? (
              <button
                type="button"
                onClick={onManageBands}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-btn px-2 text-xs font-semibold text-accent-ink hover:bg-bg-muted whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Quản lý</span>
              </button>
            ) : null}
          </div>

          {bands.length > 0 ? (
            <div className="divide-y divide-border">
              {bands.map((band) => (
                <BandCompanionCard
                  key={band.id}
                  band={band}
                  busy={busyKey === `band-${band.id}`}
                  onToggleWearMode={(id, cur) => void handleToggleWearMode(id, cur)}
                  onManageBands={onManageBands}
                />
              ))}
            </div>
          ) : null}

          {bands.length < 2 ? (
            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-semibold text-ink">Thêm LUMO Band</span>
              <div className="flex items-center gap-2">
                <Link
                  href="/quet-ma"
                  className="lumo-pressable min-h-[36px] inline-flex items-center justify-center gap-1 rounded-btn bg-accent-soft px-3 text-xs font-semibold text-accent-ink hover:bg-bg-muted whitespace-nowrap"
                >
                  <Plus aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>Quét mã</span>
                </Link>
                <TouchButton variant="secondary" size="sm" className="min-h-[36px] whitespace-nowrap" onClick={onManageBands}>
                  Nhập mã
                </TouchButton>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-xs font-semibold text-safe-ink" : "text-xs font-semibold text-danger-ink"}>
          {feedback.msg}
        </p>
      ) : null}
    </section>
  );
}
