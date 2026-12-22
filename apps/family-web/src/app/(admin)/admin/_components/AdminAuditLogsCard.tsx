import React from "react";
import { ShieldCheck } from "lucide-react";
import type { AdminAuditLogRead } from "@lumohub/family-shared";
import { formatShortDate, formatTimeHHMM } from "@lumohub/family-shared";

export function AdminAuditLogsCard({ logs }: { logs: AdminAuditLogRead[] }) {
  return (
    <section className="lumo-card p-5 space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck aria-hidden="true" className="h-5 w-5 text-accent" />
        <h2 className="text-lg font-bold text-ink">
          Nhật ký kiểm toán bảo mật gần nhất ({logs.length})
        </h2>
      </div>

      {logs.length === 0 ? (
        <p className="text-sm text-ink-muted py-2">Chưa ghi nhận sự kiện kiểm toán gần đây.</p>
      ) : (
        <ul className="divide-y divide-border">
          {logs.map((log) => (
            <li key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="space-y-0.5">
                <p className="font-bold text-ink">{log.event_code}</p>
                <p className="text-xs text-ink-secondary tabular-nums">
                  Actor #{log.actor_user_id ?? "--"} · Hộ #{log.household_id ?? "--"} · Hub #
                  {log.hub_id ?? "--"} · IP {log.ip_masked || "--"}
                </p>
              </div>
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {formatShortDate(log.created_at)} {formatTimeHHMM(log.created_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
