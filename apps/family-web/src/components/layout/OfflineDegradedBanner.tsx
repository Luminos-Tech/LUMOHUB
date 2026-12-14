"use client";

import React from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";

export function OfflineDegradedBanner() {
  const overview = useFamilyStore((s) => s.overview);
  const wsState = useFamilyStore((s) => s.wsState);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const lastSyncedAt = useFamilyStore((s) => s.lastSyncedAt);
  const loadingOverview = useFamilyStore((s) => s.loadingOverview);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);

  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";

  if (isOnlineBrowser && wsState === "connected") {
    return null;
  }
  if (!overview && isOnlineBrowser && wsState === "connecting") {
    return null;
  }

  let title = "Đang kết nối lại máy chủ";
  let detail = lastSyncedAt
    ? `Dữ liệu gần nhất lúc ${formatTimeHHMM(lastSyncedAt, tz)}.`
    : "Đang giữ liên lạc với máy chủ LUMO.";

  if (!isOnlineBrowser) {
    title = "Thiết bị đang mất mạng";
    detail = lastSyncedAt
      ? `Dữ liệu đệm lúc ${formatTimeHHMM(lastSyncedAt, tz)}.`
      : "Vui lòng kiểm tra Wi-Fi hoặc 4G.";
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-card bg-warn-soft px-4 py-3 text-ink flex flex-wrap items-center justify-between gap-2.5"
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
        className="lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-btn bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-sm hover:bg-bg-muted shrink-0 whitespace-nowrap disabled:opacity-55"
      >
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
        <span>Tải lại</span>
      </button>
    </div>
  );
}

