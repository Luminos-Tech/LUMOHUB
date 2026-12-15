"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import clsx from "clsx";
import { type IncidentRead } from "@lumohub/family-shared";
import { formatShortDate, formatTimeHHMM, incidentLabelVi } from "@/lib/format";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";

interface SafetyIncidentTimelineCardProps {
  incidents: IncidentRead[];
  timezone: string;
}

function mapIncidentMeta(status: IncidentRead["status"]): { tone: BadgeTone; label: string; dotClass: string } {
  switch (status) {
    case "open":
      return { tone: "danger", label: "Đang mở", dotClass: "bg-danger" };
    case "checking":
      return { tone: "warn", label: "Đang kiểm tra", dotClass: "bg-warn" };
    case "resolved":
      return { tone: "safe", label: "Đã xử lý", dotClass: "bg-safe" };
    case "false_alarm":
      return { tone: "offline", label: "Báo nhầm", dotClass: "bg-offline" };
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
    <section className="lumo-group p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-ink">Nhật ký an toàn gần đây</h2>
          <p className="text-xs text-ink-muted mt-0.5 leading-snug text-pretty">
            Dữ liệu tham khảo gia đình trong giai đoạn nguyên mẫu
          </p>
        </div>
        <span className="text-xs font-semibold text-ink-muted tabular-nums whitespace-nowrap shrink-0">
          {recent.length} sự kiện
        </span>
      </div>

      {recent.length === 0 ? (
        <div className="pt-1 flex items-center gap-2.5 text-xs sm:text-sm text-ink-secondary">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0" />
          <span>Chưa có cảnh báo bất thường nào được ghi nhận gần đây.</span>
        </div>
      ) : (
        <ul className={clsx(recent.length > 1 && "lumo-timeline-rail", "space-y-0")}>
          {recent.map((inc) => {
            const meta = mapIncidentMeta(inc.status);
            return (
              <li key={inc.id} className="group relative flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className={clsx(
                    "relative z-10 mt-3.5 ml-1.5 h-3 w-3 rounded-full ring-2 ring-surface shrink-0",
                    meta.dotClass
                  )}
                />
                <div className="flex-1 min-w-0 py-2.5 border-b border-border group-last:border-b-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-ink truncate leading-snug">{incidentLabelVi(inc.incident_type)}</p>
                      <p className="text-xs text-ink-secondary tabular-nums leading-snug">
                        Ghi nhận lúc {formatTimeHHMM(inc.occurred_at, timezone)} ·{" "}
                        {formatShortDate(inc.occurred_at, timezone)}
                        {inc.resolved_at ? ` · Đóng lúc ${formatTimeHHMM(inc.resolved_at, timezone)}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 whitespace-nowrap pt-0.5">
                      <StatusBadge tone={meta.tone} label={meta.label} />
                    </div>
                  </div>
                  {inc.resolution_note ? (
                    <p className="border-l-2 border-border-strong pl-2.5 text-xs text-ink-secondary">
                      Ghi chú: {inc.resolution_note}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
