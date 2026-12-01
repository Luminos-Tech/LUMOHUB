"use client";

import { useNowTick } from "@/lib/use-now-tick";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronDown, Mic, MicOff, Volume2 } from "lucide-react";
import {
  type HubOverview,
  HubSettingsPatchSchema,
  isHubHeartbeatStale,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { HubClaimForm } from "@/app/(family)/thiet-bi/_components/HubClaimForm";

interface HubDeviceCardProps {
  householdId: number;
  timezone: string;
  hub: HubOverview | null;
  embedded?: boolean;
  onChanged: () => Promise<void>;
}

export function HubDeviceCard({
  householdId,
  timezone,
  hub,
  embedded = false,
  onChanged,
}: HubDeviceCardProps) {
  const [volume, setVolume] = useState(hub?.speaker_volume ?? 80);
  const [brightness, setBrightness] = useState(hub?.led_brightness ?? 70);
  const [graceSec, setGraceSec] = useState(hub?.grace_period_sec ?? 20);
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const hubId = hub?.id;
  const hubVol = hub?.speaker_volume;
  const hubLed = hub?.led_brightness;
  const hubGrace = hub?.grace_period_sec;

  useEffect(() => {
    if (hubId == null) return;
    if (typeof hubVol === "number") setVolume(hubVol);
    if (typeof hubLed === "number") setBrightness(hubLed);
    if (typeof hubGrace === "number") setGraceSec(hubGrace);
  }, [hubId, hubVol, hubLed, hubGrace]);

  const nowMs = useNowTick();
  const hubOnline = hub ? hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs) : false;

  const handleSaveSettings = async () => {
    if (!hub) return;
    const parsed = HubSettingsPatchSchema.safeParse({
      speaker_volume: volume,
      led_brightness: brightness,
      grace_period_sec: graceSec,
    });
    if (!parsed.success) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.patchHubSettings(hub.id, parsed.data);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã đồng bộ âm lượng và đèn Halo xuống LUMO Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa lưu được cài đặt Hub." });
    } finally {
      setBusy(false);
    }
  };

  const handleSelfTest = async () => {
    if (!hub) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.selfTestHub(hub.id);
      setFeedback({ type: "ok", msg: "Đã gửi lệnh kiểm tra âm thanh và đèn Halo xuống Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Hub hiện ngoại tuyến, chưa thể kiểm tra." });
    } finally {
      setBusy(false);
    }
  };

  const handleUnclaim = async () => {
    if (!hub) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.unclaimHub(hub.id);
      setConfirmUnclaim(false);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã gỡ liên kết LUMO Hub khỏi ngôi nhà." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Hub." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={embedded ? "space-y-4" : "lumo-card p-4 sm:p-5 space-y-4"}>
      <div className="flex flex-wrap items-center gap-3.5">
        <Image
          src={hub ? "/images/products/hub-front-hero.webp" : "/images/products/setup-qr-pairing.webp"}
          alt={hub ? "Thiết bị LUMO Hub không màn hình" : "Mặt đáy LUMO Hub có mã QR ghép nối"}
          width={64}
          height={64}
          className="h-16 w-16 rounded-subcard border border-border object-cover bg-surface-elevated shrink-0"
        />
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] sm:text-base font-bold text-ink">LUMO Hub</h3>
            {hub ? (
              <StatusBadge tone={hubOnline ? "safe" : "offline"} label={hubOnline ? "Đang trực tuyến" : "Ngoại tuyến"} />
            ) : (
              <StatusBadge tone="offline" label="Chưa ghép nối" />
            )}
          </div>
          {hub ? (
            <p className="text-xs sm:text-sm text-ink-secondary tabular-nums">
              {wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)} · Cập nhật{" "}
              {hub.last_heartbeat_at ? formatTimeHHMM(hub.last_heartbeat_at, timezone) : "--:--"}
            </p>
          ) : (
            <p className="text-xs sm:text-sm text-ink-secondary">
              Nhập mã dán ở mặt đáy LUMO Hub để bắt đầu sử dụng.
            </p>
          )}
        </div>
      </div>

      {hub ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="lumo-subcard p-3.5 space-y-1">
              <p className="text-xs font-semibold text-ink-muted">Nguồn & Pin dự phòng</p>
              <p className="text-sm font-bold text-ink tabular-nums">
                {hub.is_charging_ac
                  ? `Đang cắm điện · Pin ${hub.battery_pct ?? "--"}%`
                  : `Pin dự phòng (${hub.battery_pct ?? "--"}%)`}
              </p>
            </div>
            <div className="lumo-subcard p-3.5 flex items-center gap-3">
              <Image
                src="/images/products/hub-rear-ports.webp"
                alt="Mặt sau LUMO Hub"
                width={44}
                height={44}
                className="h-11 w-11 rounded-btn border border-border object-cover bg-surface shrink-0"
              />
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold text-ink-muted">Nút gạt mic mặt sau</p>
                <p className="text-sm font-bold text-ink flex items-center gap-1.5">
                  {hub.mic_muted_hw ? (
                    <>
                      <MicOff aria-hidden="true" className="h-4 w-4 text-offline shrink-0" />
                      <span>Đang gạt tắt</span>
                    </>
                  ) : (
                    <>
                      <Mic aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0" />
                      <span>Đang bật thu âm</span>
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <div className="flex justify-between text-sm font-semibold text-ink">
                <label htmlFor="hub-vol">Âm lượng Hub</label>
                <span className="tabular-nums">{volume}%</span>
              </div>
              <input
                id="hub-vol"
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-full h-11 accent-[var(--color-accent)]"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm font-semibold text-ink">
                <label htmlFor="hub-led">Độ sáng dải đèn Halo</label>
                <span className="tabular-nums">{brightness}%</span>
              </div>
              <input
                id="hub-led"
                type="range"
                min={0}
                max={100}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full h-11 accent-[var(--color-accent)]"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm font-semibold text-ink">
                <label htmlFor="hub-grace">Thời gian chờ bấm hủy khi rơi Band</label>
                <span className="tabular-nums">{graceSec} giây</span>
              </div>
              <p className="text-xs text-ink-muted">
                Khoảng thời gian để ba mẹ bấm nút giữa hủy báo động nếu lỡ làm rơi Band.
              </p>
              <input
                id="hub-grace"
                type="range"
                min={10}
                max={30}
                value={graceSec}
                onChange={(e) => setGraceSec(Number(e.target.value))}
                className="w-full h-11 accent-[var(--color-accent)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <TouchButton loading={busy} onClick={() => void handleSaveSettings()}>
              Lưu cài đặt Hub
            </TouchButton>
            <TouchButton variant="secondary" disabled={busy || !hubOnline} onClick={() => void handleSelfTest()}>
              <Volume2 aria-hidden="true" className="h-4 w-4 text-accent-ink" />
              <span>Thử âm thanh & Đèn</span>
            </TouchButton>
          </div>

          <details className="lumo-subcard p-3.5 group">
            <summary className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-ink-secondary list-none">
              <span>Thông số kỹ thuật & Quản lý nâng cao</span>
              <ChevronDown aria-hidden="true" className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 pt-3 border-t border-border space-y-3 text-xs text-ink-secondary tabular-nums">
              <div className="grid gap-1.5 sm:grid-cols-2">
                <p>Mã thiết bị: <span className="font-semibold text-ink">{hub.serial_code}</span></p>
                <p>Phiên bản phần mềm: <span className="font-semibold text-ink">{hub.firmware_version || "Chưa rõ"}</span></p>
                <p>Kết nối mạng: <span className="font-semibold text-ink">{hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"}</span></p>
                <p>Cường độ tín hiệu: <span className="font-semibold text-ink">{typeof hub.rssi_dbm === "number" ? `${hub.rssi_dbm} dBm` : "--"}</span></p>
              </div>

              <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
                {confirmUnclaim ? (
                  <>
                    <span className="text-xs sm:text-sm font-semibold text-danger-ink">Gỡ Hub khỏi ngôi nhà?</span>
                    <div className="flex gap-2">
                      <TouchButton size="sm" variant="ghost" onClick={() => setConfirmUnclaim(false)}>Hủy</TouchButton>
                      <TouchButton size="sm" variant="danger" loading={busy} onClick={() => void handleUnclaim()}>
                        Xác nhận gỡ Hub
                      </TouchButton>
                    </div>
                  </>
                ) : (
                  <TouchButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmUnclaim(true)}>
                    <span className="text-danger-ink">Gỡ liên kết Hub khỏi nhà</span>
                  </TouchButton>
                )}
              </div>
            </div>
          </details>
        </>
      ) : (
        <HubClaimForm householdId={householdId} onClaimed={onChanged} onFeedback={setFeedback} />
      )}

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe-ink" : "text-sm font-semibold text-danger-ink"}>
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
