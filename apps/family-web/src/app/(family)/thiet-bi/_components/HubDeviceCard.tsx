"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Mic, MicOff, Volume2 } from "lucide-react";
import {
  type HubOverview,
  HubSettingsPatchSchema,
  isHubHeartbeatStale,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatTimeHHMM } from "@/lib/format";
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
  const [volume, setVolume] = useState(80);
  const [brightness, setBrightness] = useState(70);
  const [graceSec, setGraceSec] = useState(20);
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const hubOnline = hub ? hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at) : false;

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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh kiểm tra loa và đèn Halo xuống Hub." });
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
    <div className={embedded ? "space-y-4" : "lumo-card p-5 space-y-4"}>
      <div className="flex flex-wrap items-center gap-4">
        <Image
          src="/images/hub-v2/lumo-hub-studio.webp"
          alt="Thiết bị LUMO Hub v2 Warm Chalk không màn hình"
          width={80}
          height={80}
          className="h-20 w-20 rounded-subcard border border-border object-cover bg-surface-elevated shrink-0"
        />
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-ink">LUMO Hub v2</h3>
            {hub ? (
              <StatusBadge
                tone={hubOnline ? "safe" : "offline"}
                label={hubOnline ? "Đang trực tuyến" : "Ngoại tuyến"}
              />
            ) : (
              <StatusBadge tone="offline" label="Chưa ghép nối" />
            )}
          </div>
          {hub ? (
            <p className="text-sm text-ink-secondary tabular-nums">
              Mã máy {hub.serial_code} · {hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"} · Nhịp cuối{" "}
              {hub.last_heartbeat_at ? formatTimeHHMM(hub.last_heartbeat_at, timezone) : "--"}
            </p>
          ) : (
            <p className="text-sm text-ink-secondary">
              Nhập chuỗi QR hoặc mã serial + PIN 8 ký tự in ở mặt đáy thiết bị.
            </p>
          )}
        </div>
      </div>

      {hub ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="lumo-subcard p-3.5 space-y-1">
              <p className="text-xs font-semibold text-ink-muted">Nguồn & Pin dự phòng 1S2P</p>
              <p className="text-sm font-bold text-ink tabular-nums">
                {hub.is_charging_ac
                  ? `Cắm điện AC · Pin ${hub.battery_pct ?? "--"}%`
                  : `Pin dự phòng 1S2P (${hub.battery_pct ?? "--"}%)`}
              </p>
            </div>
            <div className="lumo-subcard p-3.5 space-y-1">
              <p className="text-xs font-semibold text-ink-muted">Công tắc gạt Mic (GPIO38)</p>
              <p className="text-sm font-bold text-ink flex items-center gap-1.5">
                {hub.mic_muted_hw ? (
                  <>
                    <MicOff aria-hidden="true" className="h-4 w-4 text-offline" />
                    <span>Đang gạt tắt cơ học</span>
                  </>
                ) : (
                  <>
                    <Mic aria-hidden="true" className="h-4 w-4 text-safe" />
                    <span>Đang bật thu âm</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <div className="flex justify-between text-sm font-semibold text-ink">
                <label htmlFor="hub-vol">Âm lượng loa</label>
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
                <label htmlFor="hub-led">Độ sáng đèn Halo</label>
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
                <label htmlFor="hub-grace">Thời gian chờ bấm hủy (Grace Period)</label>
                <span className="tabular-nums">{graceSec} giây</span>
              </div>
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
              <Volume2 aria-hidden="true" className="h-4 w-4" />
              <span>Kiểm tra Loa & Đèn</span>
            </TouchButton>
          </div>

          <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
            {confirmUnclaim ? (
              <>
                <span className="text-sm font-semibold text-danger">Gỡ Hub khỏi ngôi nhà?</span>
                <div className="flex gap-2">
                  <TouchButton variant="ghost" onClick={() => setConfirmUnclaim(false)}>
                    Hủy
                  </TouchButton>
                  <TouchButton variant="danger" loading={busy} onClick={() => void handleUnclaim()}>
                    Xác nhận gỡ Hub
                  </TouchButton>
                </div>
              </>
            ) : (
              <TouchButton variant="ghost" disabled={busy} onClick={() => setConfirmUnclaim(true)}>
                <span className="text-danger">Gỡ Hub khỏi nhà</span>
              </TouchButton>
            )}
          </div>
        </>
      ) : (
        <HubClaimForm
          householdId={householdId}
          onClaimed={onChanged}
          onFeedback={setFeedback}
        />
      )}

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe" : "text-sm font-semibold text-danger"}>
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
