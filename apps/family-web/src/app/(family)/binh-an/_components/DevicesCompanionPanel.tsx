"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BatteryCharging,
  BatteryMedium,
  BatteryWarning,
  Cpu,
  MicOff,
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
import { BatteryRingGauge } from "@/app/(family)/binh-an/_components/BatteryRingGauge";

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
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh nháy đèn Halo & phát thử âm thanh lên Hub." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Hub hiện ngoại tuyến, chưa thể thử âm thanh.",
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
        msg: nextMode === "chest_pendant" ? "Đã chuyển sang Band đeo cổ." : "Đã chuyển sang Band đeo tay.",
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
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
            <h2 className="text-[15px] sm:text-base font-bold text-ink truncate">Thiết bị tại nhà</h2>
          </div>
          <p className="text-xs text-ink-muted tabular-nums mt-0.5">
            {hub ? `1 Hub · ${bands.length}/2 Band` : "Chưa ghép thiết bị"}
          </p>
        </div>
        <Link
          href="/quet-ma"
          className="lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-btn bg-accent-soft px-2.5 text-xs font-semibold text-accent-ink hover:bg-bg-muted shrink-0 whitespace-nowrap"
        >
          <QrCode aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Quét QR</span>
        </Link>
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
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm sm:text-[15px] font-bold text-ink">LUMO Hub</p>
                <StatusBadge tone={hubOnline ? "safe" : "offline"} label={hubOnline ? "Trực tuyến" : "Ngoại tuyến"} />
              </div>
              <p className="text-xs text-ink-secondary tabular-nums">
                {hub.last_heartbeat_at
                  ? hubOnline
                    ? `Cập nhật lúc ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
                    : `Mất kết nối từ ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
                  : "Chưa có tín hiệu"}
              </p>
            </div>
            <BatteryRingGauge pct={hub.battery_pct} charging={hub.is_charging_ac} size={50} label="Pin dự phòng LUMO Hub" />
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              {hub.is_charging_ac ? (
                <BatteryCharging aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0" />
              ) : hub.battery_pct !== null && hub.battery_pct < 25 ? (
                <BatteryWarning aria-hidden="true" className="h-4 w-4 text-danger-ink shrink-0" />
              ) : (
                <BatteryMedium aria-hidden="true" className="h-4 w-4 text-warn-ink shrink-0" />
              )}
              <span>{hub.is_charging_ac ? "Đang cắm điện" : "Pin dự phòng"}</span>
            </span>

            <span aria-hidden="true" className="text-ink-muted">·</span>

            <span className="inline-flex items-center gap-1.5">
              {hubOnline ? <Wifi aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0" /> : <WifiOff aria-hidden="true" className="h-4 w-4 text-offline shrink-0" />}
              <span>{wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)}</span>
            </span>

            {hub.mic_muted_hw ? (
              <>
                <span aria-hidden="true" className="text-ink-muted">·</span>
                <span className="inline-flex items-center gap-1.5 text-ink">
                  <MicOff aria-hidden="true" className="h-4 w-4 text-offline shrink-0" />
                  <span>Mic đang tắt</span>
                </span>
              </>
            ) : null}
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
              <span>Thử âm thanh &amp; Đèn</span>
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
              width={56}
              height={56}
              className="h-14 w-14 rounded-subcard bg-bg-muted object-cover shrink-0"
            />
            <p className="text-xs sm:text-sm text-ink-secondary flex-1 leading-relaxed">
              Quét mã QR dưới đáy LUMO Hub để theo dõi nguồn điện, pin và điểm danh cùng ba mẹ.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/quet-ma"
              className="lumo-pressable min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-btn bg-accent px-3 text-xs sm:text-sm font-semibold text-on-accent hover:bg-accent-hover whitespace-nowrap"
            >
              <QrCode aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Quét QR ghép Hub</span>
            </Link>
            <TouchButton variant="secondary" size="sm" className="min-h-[40px] whitespace-nowrap" onClick={onOpenHubSheet}>
              Nhập mã tay
            </TouchButton>
          </div>
        </div>
      )}

      {hub ? (
        <div className="pt-3.5 border-t border-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              <Watch aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
              <span>LUMO Band của ba mẹ · {bands.length}/2</span>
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
            <div className="rounded-subcard border border-dashed border-border-strong bg-transparent p-3.5 space-y-2.5">
              <div>
                <p className="text-sm font-bold text-ink">Thêm LUMO Band</p>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Quét mã QR trên hộp Band hoặc nhập mã thủ công để theo dõi cho người thân thứ hai.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/quet-ma"
                  className="lumo-pressable min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-btn bg-accent px-3 text-xs sm:text-sm font-semibold text-on-accent hover:bg-accent-hover whitespace-nowrap"
                >
                  <Plus aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>Quét QR</span>
                </Link>
                <TouchButton variant="secondary" size="sm" className="min-h-[40px] whitespace-nowrap" onClick={onManageBands}>
                  Nhập tay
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
