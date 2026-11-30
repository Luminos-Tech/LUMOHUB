"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { isHubHeartbeatStale } from "@lumohub/family-shared";
import { formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";

export function OfflineDegradedBanner({
  suppressHubOffline = false,
}: {
  suppressHubOffline?: boolean;
}) {
  const overview = useFamilyStore((s) => s.overview);
  const wsState = useFamilyStore((s) => s.wsState);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const lastSyncedAt = useFamilyStore((s) => s.lastSyncedAt);
  const loadingOverview = useFamilyStore((s) => s.loadingOverview);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const hub = overview?.hub ?? null;
  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";
  const hubStale = hub ? !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs) : false;

  if (isOnlineBrowser && !hubStale && wsState === "connected") {
    return null;
  }
  if (!overview && isOnlineBrowser && wsState === "connecting") {
    return null;
  }
  if (suppressHubOffline && isOnlineBrowser && hubStale && wsState === "connected") {
    return null;
  }

  let title = "Đang đồng bộ lại kết nối thời gian thực";
  let detail = lastSyncedAt
    ? `Dữ liệu gần nhất lúc ${formatTimeHHMM(lastSyncedAt, tz)}.`
    : "Đang giữ liên lạc với máy chủ LUMO.";

  if (!isOnlineBrowser) {
    title = "Điện thoại hoặc máy tính đang mất mạng";
    detail = lastSyncedAt
      ? `Đang hiển thị dữ liệu đệm từ ${formatTimeHHMM(lastSyncedAt, tz)}.`
      : "Vui lòng kiểm tra Wi-Fi hoặc 4G.";
  } else if (hub && hubStale) {
    const lastHb = formatTimeHHMM(hub.last_heartbeat_at, tz);
    title = "LUMO Hub tạm mất tín hiệu quá 5 phút";
    detail = hub.last_heartbeat_at
      ? `Tín hiệu cuối từ Hub lúc ${lastHb}. Kiểm tra nguồn điện hoặc Wi-Fi tại nhà ba mẹ.`
      : "Hub chưa gửi nhịp kết nối đầu tiên. Vui lòng kiểm tra Wi-Fi tại nhà.";
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-subcard border border-warn/40 bg-warn-soft px-3.5 py-2.5 text-ink flex flex-wrap items-center justify-between gap-2.5"
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <WifiOff aria-hidden="true" className="h-4 w-4 text-warn-ink shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-ink">{title}</p>
          <p className="text-xs text-ink-secondary leading-snug">{detail}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void refreshOverview()}
        disabled={loadingOverview || !isOnlineBrowser}
        className="lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-btn border border-warn/40 bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-bg-muted shrink-0 whitespace-nowrap disabled:opacity-55"
      >
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
        <span>Cập nhật lại</span>
      </button>
    </div>
  );
}
