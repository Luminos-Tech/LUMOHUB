"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import {
  type IncidentStatus,
  type OrgIncidentRead,
  type OrgRole,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatShortDate, formatTimeHHMM, incidentLabelVi } from "@/lib/format";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface OrgIncidentsPanelProps {
  orgId: number;
  myRole: OrgRole | null | undefined;
  incidents: OrgIncidentRead[];
  statusFilter: IncidentStatus | "all";
  onFilterChange: (next: IncidentStatus | "all") => Promise<void>;
  onChanged: () => Promise<void>;
}

const FILTERS: { value: IncidentStatus | "all"; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "open", label: "Chờ nhận" },
  { value: "checking", label: "Đang kiểm tra" },
  { value: "resolved", label: "Đã xử lý" },
  { value: "false_alarm", label: "Báo nhầm" },
];

const STATUS_BADGE: Record<
  IncidentStatus,
  { tone: "danger" | "warn" | "safe" | "offline"; label: string }
> = {
  open: { tone: "danger", label: "Chờ tiếp nhận" },
  checking: { tone: "warn", label: "Đang kiểm tra" },
  resolved: { tone: "safe", label: "Đã xử lý" },
  false_alarm: { tone: "offline", label: "Báo nhầm" },
};

export function OrgIncidentsPanel({
  orgId,
  myRole,
  incidents,
  statusFilter,
  onFilterChange,
  onChanged,
}: OrgIncidentsPanelProps) {
  const canAct = myRole === "org_admin" || myRole === "care_staff";
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleClaim = async (iid: number) => {
    setBusyId(iid);
    setFeedback(null);
    try {
      await apiClient.claimCheckOrgIncident(orgId, iid);
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã nhận kiểm tra sự cố #${iid}.` });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa thể tiếp nhận sự cố này.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (iid: number, status: "resolved" | "false_alarm") => {
    setBusyId(iid);
    setFeedback(null);
    try {
      const note = notes[iid]?.trim() || null;
      await apiClient.resolveOrgIncident(orgId, iid, {
        status,
        resolution_note: note,
      });
      await onChanged();
      setFeedback({
        type: "ok",
        msg: status === "resolved" ? `Đã đóng sự cố #${iid} là đã xử lý.` : `Đã đánh dấu báo nhầm sự cố #${iid}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa thể đóng sự cố lúc này.",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => {
          const active = statusFilter === f.value;
          return (
            <button
              key={f.value}
              type="button"
              onClick={() => void onFilterChange(f.value)}
              className={`min-h-[44px] rounded-full px-4 text-sm font-semibold border transition-colors ${
                active
                  ? "border-accent bg-accent text-on-accent"
                  : "border-border bg-surface text-ink-secondary hover:bg-bg-muted"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {!canAct ? (
        <p className="rounded-subcard border border-border bg-bg-muted px-4 py-3 text-sm text-ink-secondary">
          Tài khoản hiện tại ở chế độ Chỉ xem (viewer), không thực hiện thao tác nhận hoặc đóng sự cố.
        </p>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={`rounded-subcard px-4 py-3 text-sm font-semibold ${
            feedback.type === "err" ? "bg-danger-soft text-danger" : "bg-safe-soft text-safe"
          }`}
        >
          {feedback.msg}
        </p>
      ) : null}

      {incidents.length === 0 ? (
        <EmptyStateCard
          icon={<ShieldCheck aria-hidden="true" className="h-6 w-6" />}
          title="Không có sự cố phù hợp bộ lọc"
          description="Khi có tín hiệu SOS, té ngã hoặc cảnh báo bất thường từ các phòng trực thuộc, sự cố sẽ hiện ở đây."
          ctaLabel="Làm mới danh sách"
          onAction={() => void onChanged()}
        />
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => {
            const st = STATUS_BADGE[inc.status];
            return (
              <article key={inc.id} className="lumo-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        aria-hidden="true"
                        className={`h-4 w-4 ${inc.status === "open" ? "text-danger" : "text-warn"}`}
                      />
                      <h3 className="text-base font-bold text-ink">
                        {inc.household_name} · {incidentLabelVi(inc.incident_type)}
                      </h3>
                    </div>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Sự cố #{inc.id} · Mức {inc.severity} · Lúc {formatTimeHHMM(inc.occurred_at)} ngày{" "}
                      {formatShortDate(inc.occurred_at)}
                    </p>
                  </div>
                  <StatusBadge tone={st.tone} label={st.label} pulse={inc.status === "open"} />
                </div>

                {inc.checking_by_name ? (
                  <p className="text-sm text-ink-secondary">
                    Nhân sự phụ trách: <span className="font-semibold text-ink">{inc.checking_by_name}</span>
                  </p>
                ) : null}

                {canAct && inc.status === "open" ? (
                  <div className="pt-2 border-t border-border flex justify-end">
                    <TouchButton
                      variant="primary"
                      loading={busyId === inc.id}
                      onClick={() => void handleClaim(inc.id)}
                    >
                      Nhận kiểm tra ngay
                    </TouchButton>
                  </div>
                ) : null}

                {canAct && inc.status === "checking" ? (
                  <div className="pt-2 border-t border-border space-y-2.5">
                    <input
                      type="text"
                      value={notes[inc.id] ?? ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [inc.id]: e.target.value }))
                      }
                      placeholder="Ghi chú xác minh tại phòng (tùy chọn)..."
                      aria-label={`Ghi chú xử lý sự cố ${inc.id}`}
                      className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      <TouchButton
                        variant="secondary"
                        loading={busyId === inc.id}
                        onClick={() => void handleResolve(inc.id, "false_alarm")}
                      >
                        Đánh dấu báo nhầm
                      </TouchButton>
                      <TouchButton
                        variant="safe"
                        loading={busyId === inc.id}
                        onClick={() => void handleResolve(inc.id, "resolved")}
                      >
                        <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                        <span>Xác nhận đã xử lý an toàn</span>
                      </TouchButton>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
