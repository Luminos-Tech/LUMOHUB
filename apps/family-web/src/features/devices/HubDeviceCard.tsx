"use client";

import { useNowTick } from "@/hooks/useNowTick";
import React, { useEffect, useRef, useState } from "react";
import { Battery, Check, Mic, MicOff, Sun, Timer, Volume2, Wifi, WifiOff, Zap } from "lucide-react";
import {
  type HubOverview,
  HubSettingsPatchSchema,
  isHubHeartbeatStale,
  formatOfflineElapsedVi,
  formatTimeHHMM,
  wifiSignalLabelVi,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { hapticFeedback } from "@/lib/haptics";
import { pushToast } from "@/stores/ui-store";
import { DeviceAvatarBadge } from "@/components/ui/DeviceAvatarBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { HubClaimForm } from "@/features/devices/HubClaimForm";

interface HubDeviceCardProps {
  householdId: number;
  timezone: string;
  hub: HubOverview | null;
  embedded?: boolean;
  onChanged: () => Promise<void>;
  onSaved?: () => void;
}

const pctVar = (pct: number): React.CSSProperties =>
  ({ "--range-pct": `${pct}%` }) as React.CSSProperties;

export function HubDeviceCard({
  householdId,
  timezone,
  hub,
  embedded = false,
  onChanged,
  onSaved,
}: HubDeviceCardProps) {
  const [volume, setVolume] = useState(hub?.speaker_volume ?? 80);
  const [brightness, setBrightness] = useState(hub?.led_brightness ?? 70);
  const [graceSec, setGraceSec] = useState(hub?.grace_period_sec ?? 20);
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selfTestSent, setSelfTestSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const selfTestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (selfTestTimerRef.current) clearTimeout(selfTestTimerRef.current);
  }, []);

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
    setErrorMsg(null);
    try {
      await apiClient.patchHubSettings(hub.id, parsed.data);
      await onChanged();
      hapticFeedback.success();
      pushToast("Đã lưu cài đặt Hub", "success");
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa lưu được.");
    } finally {
      setBusy(false);
    }
  };

  const handleSelfTest = async () => {
    if (!hub) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.selfTestHub(hub.id);
      setSelfTestSent(true);
      hapticFeedback.success();
      pushToast("Đã gửi lệnh thử Hub", "success");
      if (selfTestTimerRef.current) clearTimeout(selfTestTimerRef.current);
      selfTestTimerRef.current = setTimeout(() => setSelfTestSent(false), 2000);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Hub ngoại tuyến.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnclaim = async () => {
    if (!hub) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.unclaimHub(hub.id);
      setConfirmUnclaim(false);
      await onChanged();
      hapticFeedback.light();
      pushToast("Đã gỡ LUMO Hub", "info");
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Hub.");
    } finally {
      setBusy(false);
    }
  };

  const pctGrace = ((graceSec - 10) / 20) * 100;
  const offlineLabel = hub && !hubOnline ? formatOfflineElapsedVi(hub.last_heartbeat_at, nowMs) : null;

  return (
    <div className={embedded ? "divide-y divide-border" : "lumo-card p-4 sm:p-5 divide-y divide-border"}>
      <div className="pb-3.5 flex items-center gap-3">
        <DeviceAvatarBadge
          src={hub ? "/images/products/hub-front-hero.webp" : "/images/products/setup-qr-pairing.webp"}
          alt={hub ? "LUMO Hub" : "Mã QR LUMO Hub"}
          status={!hub ? "offline" : hubOnline ? "online" : "offline"}
          offlineLabel={offlineLabel}
          dimmed={!hub || !hubOnline}
          size={46}
        />
        <div className="space-y-1 min-w-0 flex-1">
          {!embedded ? <h3 className="text-[15px] font-bold text-ink">LUMO Hub</h3> : null}
          {hub ? (
            <>
              <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                {hubOnline ? (
                  <Wifi aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink shrink-0" />
                ) : (
                  <WifiOff aria-hidden="true" className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                )}
                <span className={hubOnline ? "text-safe-ink truncate" : "text-ink-secondary truncate"}>
                  {hubOnline ? wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm) : "Ngoại tuyến"}
                  {hub.last_heartbeat_at ? ` · ${formatTimeHHMM(hub.last_heartbeat_at, timezone)}` : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-ink-secondary tabular-nums">
                <span className="inline-flex items-center gap-1">
                  {hub.is_charging_ac ? (
                    <Zap aria-hidden="true" className="h-3 w-3 text-power-ink shrink-0" />
                  ) : (
                    <Battery aria-hidden="true" className="h-3 w-3 text-warn-ink shrink-0" />
                  )}
                  <span>{hub.is_charging_ac ? `Cắm điện ${hub.battery_pct ?? "--"}%` : `Pin ${hub.battery_pct ?? "--"}%`}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  {hub.mic_muted_hw ? (
                    <MicOff aria-hidden="true" className="h-3 w-3 text-offline shrink-0" />
                  ) : (
                    <Mic aria-hidden="true" className="h-3 w-3 text-safe-ink shrink-0" />
                  )}
                  <span>{hub.mic_muted_hw ? "Mic tắt" : "Mic bật"}</span>
                </span>
              </div>
            </>
          ) : (
            <p className="text-xs sm:text-sm text-ink-secondary">
              Nhập mã dưới đáy LUMO Hub để kết nối.
            </p>
          )}
        </div>
      </div>

      {hub ? (
        <>
          <div className="divide-y divide-border">
            {[
              { id: "hub-vol", icon: <Volume2 aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />, label: "Âm lượng", valueText: `${volume}%`, min: 0, max: 100, value: volume, pct: volume, onChange: setVolume },
              { id: "hub-led", icon: <Sun aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />, label: "Đèn Halo", valueText: `${brightness}%`, min: 0, max: 100, value: brightness, pct: brightness, onChange: setBrightness },
              { id: "hub-grace", icon: <Timer aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />, label: "Hủy báo rơi", valueText: `${graceSec}s`, min: 10, max: 30, value: graceSec, pct: pctGrace, onChange: setGraceSec },
            ].map((item) => (
              <div key={item.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={item.id} className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-ink">
                    {item.icon}
                    <span>{item.label}</span>
                  </label>
                  <span className="text-xs font-bold text-accent-ink tabular-nums shrink-0">{item.valueText}</span>
                </div>
                <input id={item.id} type="range" min={item.min} max={item.max} value={item.value} onChange={(e) => item.onChange(Number(e.target.value))} style={pctVar(item.pct)} className="lumo-range mt-1" />
              </div>
            ))}
          </div>

          <div className="pt-3.5 space-y-2.5">
            {confirmUnclaim ? (
              <div className="rounded-subcard bg-danger-soft px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-danger-ink">Gỡ Hub khỏi nhà này?</span>
                <div className="flex gap-2">
                  <TouchButton size="sm" variant="ghost" onClick={() => setConfirmUnclaim(false)}>Hủy</TouchButton>
                  <TouchButton size="sm" variant="danger" loading={busy} onClick={() => void handleUnclaim()}>
                    Gỡ
                  </TouchButton>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmUnclaim(true)}
                  className="text-xs font-semibold text-danger-ink hover:underline px-1.5 py-1.5 disabled:opacity-50"
                >
                  Gỡ Hub
                </button>
                <div className="flex items-center gap-2">
                  <TouchButton size="sm" variant="secondary" disabled={busy || !hubOnline} onClick={() => void handleSelfTest()}>
                    {selfTestSent ? (
                      <Check aria-hidden="true" className="h-4 w-4 text-safe-ink" />
                    ) : (
                      <Volume2 aria-hidden="true" className="h-4 w-4 text-accent-ink" />
                    )}
                    <span>{selfTestSent ? "Đã gửi" : "Thử Hub"}</span>
                  </TouchButton>
                  <TouchButton size="sm" loading={busy} onClick={() => void handleSaveSettings()}>
                    Lưu
                  </TouchButton>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="pt-3.5">
          <HubClaimForm householdId={householdId} onClaimed={onChanged} onError={setErrorMsg} />
        </div>
      )}

      {errorMsg ? (
        <div className="pt-3">
          <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-danger-ink">
            {errorMsg}
          </p>
        </div>
      ) : null}
    </div>
  );
}
