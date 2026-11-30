"use client";

import React from "react";
import Link from "next/link";
import { BandOverview } from "@lumohub/family-shared";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface BandsSummaryCardProps {
  bands: BandOverview[];
}

export function BandsSummaryCard({ bands }: BandsSummaryCardProps) {
  if (bands.length === 0) {
    return (
      <section className="lumo-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink">Phụ kiện LUMO Band v2</h2>
          <p className="text-sm text-ink-secondary">
            Chưa ghép nối vòng đeo tay hoặc mặt dây chuyền cho ba mẹ.
          </p>
        </div>
        <Link
          href="/thiet-bi"
          className="lumo-pressable min-h-[44px] inline-flex items-center justify-center rounded-btn border border-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-accent hover:bg-bg-muted"
        >
          Thêm Band v2
        </Link>
      </section>
    );
  }

  return (
    <section className="lumo-card p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-ink">
            Nhịp sinh hoạt từ vòng đeo hôm nay
          </h2>
          <p className="text-xs text-ink-muted">Dữ liệu tham khảo gia đình</p>
        </div>
        <Link
          href="/thiet-bi"
          className="min-h-[44px] inline-flex items-center rounded-btn px-2 text-sm font-semibold text-accent hover:bg-bg-muted"
        >
          Vòng đeo ›
        </Link>
      </div>

      <div className="divide-y divide-border">
        {bands.map((band) => {
          const isLow = band.battery_pct !== null && band.battery_pct < 20;
          const badgeTone =
            band.safety_status === "battery_low" || isLow
              ? "warn"
              : band.is_ble_connected
                ? "safe"
                : "offline";
          const badgeText =
            band.safety_status === "battery_low" || isLow
              ? `Pin yếu ${band.battery_pct ?? "--"}%`
              : band.is_ble_connected
                ? "Kết nối tốt"
                : "Chưa thấy BLE";

          return (
            <div
              key={band.id}
              className="py-3 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <p className="text-base font-bold text-ink">
                  {band.elder_name} ·{" "}
                  <span className="font-medium text-ink-secondary">
                    {band.wear_mode === "wrist_band" ? "Vòng tay" : "Đeo cổ"}
                  </span>
                </p>
                <p className="text-sm text-ink-secondary tabular-nums">
                  Vận động {band.activity_minutes_today} phút · {band.steps_today} bước · Pin{" "}
                  {band.battery_pct !== null ? `${band.battery_pct}%` : "--"}
                </p>
              </div>
              <StatusBadge tone={badgeTone} label={badgeText} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
