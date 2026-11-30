"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { type IncidentRead } from "@lumohub/family-shared";
import { formatShortDate, formatTimeHHMM, incidentLabelVi } from "@/lib/format";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";

interface SafetyIncidentTimelineCardProps {
  incidents: IncidentRead[];
  timezone: string;
}

function mapIncidentBadge(status: IncidentRead["status"]): { tone: BadgeTone; label: string } {
  switch (status) {
    case "open":
      return { tone: "danger", label: "Đang mở" };
    case "checking":
      return { tone: "warn", label: "Đang kiểm tra" };
    case "resolved":
      return { tone: "safe", label: "Đã xử lý" };
    case "false_alarm":
      return { tone: "offline", label: "Báo nhầm" };
  }
}

export function SafetyIncidentTimelineCard({
  incidents,
  timezone,
}: SafetyIncidentTimelineCardProps) {
  const recent = [...incidents]
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))
    .slice(0, 8);

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-3">
      <div>
        <h2 className="text-[15px] sm:text-base font-bold text-ink">Nhật ký an toàn gần đây</h2>
        <p className="text-xs text-ink-muted">
          Dữ liệu tham khảo gia đình trong giai đoạn nguyên mẫu
        </p>
      </div>

      {recent.length === 0 ? (
        <div className="lumo-subcard p-3.5 flex items-center gap-2.5 text-xs sm:text-sm text-ink-secondary">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0" />
          <span>Chưa có cảnh báo bất thường nào được ghi nhận gần đây.</span>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {recent.map((inc) => {
            const badge = mapIncidentBadge(inc.status);
            return (
              <li
                key={inc.id}
                className="py-3 first:pt-1 last:pb-1 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-ink truncate">
                      {incidentLabelVi(inc.incident_type)}
                    </p>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      Ghi nhận lúc {formatTimeHHMM(inc.occurred_at, timezone)} ·{" "}
                      {formatShortDate(inc.occurred_at, timezone)}
                      {inc.resolved_at
                        ? ` · Đóng lúc ${formatTimeHHMM(inc.resolved_at, timezone)}`
                        : ""}
                    </p>
                  </div>
                  <StatusBadge tone={badge.tone} label={badge.label} />
                </div>
                {inc.resolution_note ? (
                  <p className="rounded-btn bg-surface-elevated border border-border px-2.5 py-1.5 text-xs text-ink-secondary">
                    Ghi chú: {inc.resolution_note}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
