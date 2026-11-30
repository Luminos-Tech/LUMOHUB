"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Cpu, Mic, MicOff, Wifi, WifiOff } from "lucide-react";
import { isHubHeartbeatStale, type OverviewResponse, type VoiceRead } from "@lumohub/family-shared";
import { formatTimeHHMM } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface HomeHardwareGlanceCardProps {
  overview: OverviewResponse;
  voices: VoiceRead[];
}

export function HomeHardwareGlanceCard({
  overview,
  voices,
}: HomeHardwareGlanceCardProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const hub = overview.hub;
  const tz = overview.household.timezone;
  const hubStale = hub ? !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs) : false;
  const hubOnline = Boolean(hub && !hubStale);

  const slotsCount = voices.length;

  return (
    <section className="lumo-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu aria-hidden="true" className="h-4 w-4 text-accent" />
          <h2 className="text-base font-bold text-ink">Thiết bị tại nhà</h2>
        </div>
        <Link
          href="/thiet-bi"
          className="min-h-[44px] inline-flex items-center gap-1 rounded-btn px-2 text-sm font-semibold text-accent hover:bg-bg-muted"
        >
          <span>Cài đặt</span>
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>

      {hub ? (
        <div className="lumo-subcard p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-ink">LUMO Hub ({hub.serial_code})</p>
              <p className="text-xs text-ink-secondary tabular-nums">
                {hub.last_heartbeat_at
                  ? `Nhịp gần nhất ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
                  : "Chưa có nhịp kết nối"}
              </p>
            </div>
            <StatusBadge
              tone={hubOnline ? "safe" : "offline"}
              label={hubOnline ? "Trực tuyến" : "Ngoại tuyến"}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-ink-secondary pt-2 border-t border-border">
            <span className="inline-flex items-center gap-1.5">
              {hubOnline ? (
                <Wifi aria-hidden="true" className="h-3.5 w-3.5 text-safe" />
              ) : (
                <WifiOff aria-hidden="true" className="h-3.5 w-3.5 text-offline" />
              )}
              <span>{hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"}</span>
            </span>
            <span className="tabular-nums text-right">
              {hub.is_charging_ac
                ? `Điện AC · Pin ${hub.battery_pct ?? "--"}%`
                : `Pin 1S2P ${hub.battery_pct ?? "--"}%`}
            </span>
            <span className="col-span-2 inline-flex items-center gap-1.5">
              {hub.mic_muted_hw ? (
                <>
                  <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-offline" />
                  <span>Mic cứng đang gạt tắt (GPIO38)</span>
                </>
              ) : (
                <>
                  <Mic aria-hidden="true" className="h-3.5 w-3.5 text-safe" />
                  <span>Mic thoại đang bật thu âm</span>
                </>
              )}
            </span>
          </div>
        </div>
      ) : (
        <div className="lumo-subcard p-3.5 flex items-center justify-between gap-3">
          <p className="text-sm text-ink-secondary">Chưa ghép nối LUMO Hub cho ngôi nhà.</p>
          <Link
            href="/thiet-bi"
            className="min-h-[44px] inline-flex items-center rounded-btn bg-accent-soft px-3 text-sm font-semibold text-accent shrink-0"
          >
            Ghép Hub
          </Link>
        </div>
      )}

      <Link
        href="/loi-nhan"
        className="lumo-pressable lumo-subcard p-3.5 flex items-center justify-between gap-3 hover:border-border-strong"
      >
        <div>
          <p className="text-sm font-bold text-ink">Lời nhắn giọng gia đình</p>
          <p className="text-xs text-ink-secondary tabular-nums">
            {slotsCount > 0
              ? `Đã thu ${slotsCount} / 4 ô cố định sẵn sàng phát`
              : "Chưa có bản ghi nào, chạm để thu câu đầu tiên"}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-bold text-accent tabular-nums shrink-0">
          <span>{slotsCount}/4</span>
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </span>
      </Link>
    </section>
  );
}
