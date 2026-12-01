"use client";

import { useNowTick } from "@/lib/use-now-tick";
import React, { useState } from "react";
import { Radio, Unlink, UploadCloud } from "lucide-react";
import { type AdminHubRead, isHubHeartbeatStale } from "@lumohub/family-shared";
import { formatShortDate, formatTimeHHMM } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { AdminHubModals } from "@/app/(admin)/admin/_components/AdminHubModals";

interface AdminHubsSectionProps {
  hubs: AdminHubRead[];
  onChanged: () => Promise<void>;
}

export function AdminHubsSection({ hubs, onChanged }: AdminHubsSectionProps) {
  const [unclaimTarget, setUnclaimTarget] = useState<AdminHubRead | null>(null);
  const [otaTarget, setOtaTarget] = useState<AdminHubRead | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const nowMs = useNowTick();
  return (
    <section className="lumo-card p-5 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink">Danh sách Hub kỹ thuật ({hubs.length})</h2>
        <p className="text-sm text-ink-secondary">
          Chỉ hiển thị thông số kỹ thuật thiết bị (firmware, sóng RSSI, MAC Band); không đọc nội dung lời nhắn riêng tư.
        </p>
      </div>

      {feedback ? (
        <p role="status" className="rounded-subcard bg-safe-soft px-3.5 py-2.5 text-sm font-semibold text-safe">
          {feedback}
        </p>
      ) : null}

      {hubs.length === 0 ? (
        <p className="text-sm text-ink-muted py-3">Chưa có LUMO Hub nào trong hệ thống.</p>
      ) : (
        <div className="space-y-3">
          {hubs.map((hub) => {
            const online = hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs);
            return (
              <div key={hub.id} className="lumo-subcard p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-ink tabular-nums">
                        {hub.serial_code}
                      </span>
                      <StatusBadge
                        tone={online ? "safe" : "offline"}
                        label={online ? "Trực tuyến" : "Ngoại tuyến"}
                      />
                      {hub.household_id !== null ? (
                        <StatusBadge tone="accent" label={`Hộ #${hub.household_id}`} />
                      ) : (
                        <StatusBadge tone="offline" label="Chưa ghép hộ" />
                      )}
                    </div>
                    <p className="text-sm text-ink-secondary tabular-nums">
                      FW {hub.firmware_version || "--"} ·{" "}
                      {hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"} · RSSI{" "}
                      {hub.rssi_dbm !== null ? `${hub.rssi_dbm} dBm` : "--"} · Nhịp cuối{" "}
                      {hub.last_heartbeat_at
                        ? `${formatTimeHHMM(hub.last_heartbeat_at)} ${formatShortDate(hub.last_heartbeat_at)}`
                        : "Chưa có"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <TouchButton
                      variant="secondary"
                      disabled={!online}
                      onClick={() => {
                        setFeedback(null);
                        setOtaTarget(hub);
                      }}
                    >
                      <UploadCloud aria-hidden="true" className="h-4 w-4 text-accent" />
                      <span>Phát lệnh OTA</span>
                    </TouchButton>
                    <TouchButton
                      variant="secondary"
                      disabled={hub.household_id === null}
                      onClick={() => {
                        setFeedback(null);
                        setUnclaimTarget(hub);
                      }}
                    >
                      <Unlink aria-hidden="true" className="h-4 w-4 text-danger" />
                      <span className="text-danger">Unclaim cưỡng bức</span>
                    </TouchButton>
                  </div>
                </div>

                {hub.bands.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-border">
                    {hub.bands.map((band) => (
                      <span
                        key={band.id}
                        className="inline-flex items-center gap-2 rounded-btn border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary tabular-nums"
                      >
                        <Radio aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
                        <span>
                          Slot {band.slot_index} · {band.ble_mac} ·{" "}
                          {band.is_ble_connected ? "BLE OK" : "Mất BLE"} · Pin{" "}
                          {band.battery_pct ?? "--"}%
                        </span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <AdminHubModals
        unclaimTarget={unclaimTarget}
        otaTarget={otaTarget}
        onClose={() => {
          setUnclaimTarget(null);
          setOtaTarget(null);
        }}
        onSuccess={async (msg) => {
          setFeedback(msg);
          await onChanged();
        }}
      />
    </section>
  );
}
