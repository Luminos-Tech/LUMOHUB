"use client";

import { useNowTick } from "@/lib/use-now-tick";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Battery, ChevronDown, Mic, MicOff, Sun, Timer, Volume2, Zap } from "lucide-react";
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

const pctVar = (pct: number): React.CSSProperties =>
  ({ "--range-pct": `${pct}%` }) as React.CSSProperties;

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

  const pctGrace = ((graceSec - 10) / 20) * 100;

  return (
    <div className={embedded ? "space-y-3.5" : "lumo-card p-4 sm:p-5 space-y-4"}>
      <div className="flex items-center gap-3">
        <Image
          src={hub ? "/images/products/hub-front-hero.webp" : "/images/products/setup-qr-pairing.webp"}
          alt={hub ? "Thiết bị LUMO Hub không màn hình" : "Mặt đáy LUMO Hub có mã QR ghép nối"}
          width={56}
          height={56}
          className="h-14 w-14 rounded-[16px] object-cover bg-surface-elevated shrink-0"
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
            <p className="text-xs text-ink-secondary tabular-nums truncate">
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
          <div className="pt-3 border-t border-border grid grid-cols-2 divide-x divide-border">
            <div className="pr-3 space-y-1 min-w-0">
              <p className="text-[11px] font-semibold text-ink-muted flex items-center gap-1.5">
                {hub.is_charging_ac ? (
                  <Zap aria-hidden="true" className="h-3.5 w-3.5 text-power-ink shrink-0" />
                ) : (
                  <Battery aria-hidden="true" className="h-3.5 w-3.5 text-warn-ink shrink-0" />
                )}
                <span>Nguồn & Pin</span>
              </p>
              <p className="text-xs sm:text-sm font-bold text-ink tabular-nums truncate">
                {hub.is_charging_ac ? `Cắm điện · ${hub.battery_pct ?? "--"}%` : `Pin dự phòng · ${hub.battery_pct ?? "--"}%`}
              </p>
            </div>
            <div className="pl-3.5 space-y-1 min-w-0">
              <p className="text-[11px] font-semibold text-ink-muted flex items-center gap-1.5">
                {hub.mic_muted_hw ? (
                  <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-offline shrink-0" />
                ) : (
                  <Mic aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink shrink-0" />
                )}
                <span>Công tắc mic</span>
              </p>
              <p className="text-xs sm:text-sm font-bold text-ink truncate">
                {hub.mic_muted_hw ? "Đang tắt" : "Đang bật"}
              </p>
            </div>
          </div>

          <div className="border-t border-border lumo-hairline-divide">
            {[
              { id: "hub-vol", icon: <Volume2 aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />, label: "Âm lượng Hub", valueText: `${volume}%`, min: 0, max: 100, value: volume, pct: volume, onChange: setVolume },
              { id: "hub-led", icon: <Sun aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />, label: "Độ sáng đèn Halo", valueText: `${brightness}%`, min: 0, max: 100, value: brightness, pct: brightness, onChange: setBrightness },
              { id: "hub-grace", icon: <Timer aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />, label: "Chờ bấm hủy rơi Band", helper: "Thời gian ba mẹ bấm nút hủy nếu lỡ rơi Band.", valueText: `${graceSec} giây`, min: 10, max: 30, value: graceSec, pct: pctGrace, onChange: setGraceSec },
            ].map((item) => (
              <div key={item.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={item.id} className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    {item.icon}
                    <span>{item.label}</span>
                  </label>
                  <span className="rounded-full bg-bg-muted/80 px-2.5 py-0.5 text-xs font-bold text-accent-ink tabular-nums shrink-0">{item.valueText}</span>
                </div>
                {item.helper ? <p className="text-[11px] text-ink-muted mt-0.5">{item.helper}</p> : null}
                <input id={item.id} type="range" min={item.min} max={item.max} value={item.value} onChange={(e) => item.onChange(Number(e.target.value))} style={pctVar(item.pct)} className="lumo-range mt-1" />
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <TouchButton variant="secondary" disabled={busy || !hubOnline} onClick={() => void handleSelfTest()}>
              <Volume2 aria-hidden="true" className="h-4 w-4 text-accent-ink" />
              <span>Thử Hub</span>
            </TouchButton>
            <TouchButton className="flex-1" loading={busy} onClick={() => void handleSaveSettings()}>
              Lưu cài đặt Hub
            </TouchButton>
          </div>

          <details className="pt-3 border-t border-border group">
            <summary className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-ink-secondary list-none">
              <span>Thông số kỹ thuật & Nâng cao</span>
              <ChevronDown aria-hidden="true" className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-2.5 pt-2.5 border-t border-border/70 space-y-2.5 text-xs text-ink-secondary tabular-nums">
              <div className="grid gap-1.5 grid-cols-2">
                <p>Mã thiết bị: <span className="font-semibold text-ink">{hub.serial_code}</span></p>
                <p>Phần mềm: <span className="font-semibold text-ink">{hub.firmware_version || "Chưa rõ"}</span></p>
                <p>Mạng: <span className="font-semibold text-ink">{hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"}</span></p>
                <p>Tín hiệu: <span className="font-semibold text-ink">{typeof hub.rssi_dbm === "number" ? `${hub.rssi_dbm} dBm` : "--"}</span></p>
              </div>
              <div className="pt-2 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
                {confirmUnclaim ? (
                  <>
                    <span className="text-xs font-semibold text-danger-ink">Gỡ Hub khỏi nhà?</span>
                    <div className="flex gap-2">
                      <TouchButton size="sm" variant="ghost" onClick={() => setConfirmUnclaim(false)}>Hủy</TouchButton>
                      <TouchButton size="sm" variant="danger" loading={busy} onClick={() => void handleUnclaim()}>
                        Xác nhận gỡ Hub
                      </TouchButton>
                    </div>
                  </>
                ) : (
                  <TouchButton size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmUnclaim(true)}>
                    <span className="text-danger-ink">Gỡ liên kết Hub</span>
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
        <p
          role="status"
          className={
            feedback.type === "ok"
              ? "rounded-subcard bg-safe-soft px-3.5 py-2 text-sm font-semibold text-safe-ink"
              : "rounded-subcard bg-danger-soft px-3.5 py-2 text-sm font-semibold text-danger-ink"
          }
        >
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
