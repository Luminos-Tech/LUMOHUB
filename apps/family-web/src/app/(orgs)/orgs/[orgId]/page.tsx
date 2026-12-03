"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";
import type {
  IncidentStatus,
  OrgDashboardRead,
  OrgIncidentRead,
  OrgMemberRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError, setUnauthorizedHandler } from "@/lib/api-client";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { TouchButton } from "@/components/ui/TouchButton";
import { OrgRoomsPanel } from "@/app/(orgs)/orgs/[orgId]/_components/OrgRoomsPanel";
import { OrgIncidentsPanel } from "@/app/(orgs)/orgs/[orgId]/_components/OrgIncidentsPanel";
import { OrgMembersPanel } from "@/app/(orgs)/orgs/[orgId]/_components/OrgMembersPanel";

type TabKey = "rooms" | "incidents" | "members";

export default function OrgDetailPage() {
  const params = useParams<{ orgId: string }>();
  const router = useRouter();
  const orgId = Number(params.orgId);

  const [tab, setTab] = useState<TabKey>("rooms");
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | "all">("all");
  const statusFilterRef = useRef<IncidentStatus | "all">("all");
  const [dashboard, setDashboard] = useState<OrgDashboardRead | null>(null);
  const [incidents, setIncidents] = useState<OrgIncidentRead[]>([]);
  const [members, setMembers] = useState<OrgMemberRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);

  const loadAll = useCallback(
    async (filter?: IncidentStatus | "all", silent = false) => {
      if (!Number.isInteger(orgId) || orgId <= 0) {
        setErrorMsg("Mã tổ chức không hợp lệ.");
        setLoading(false);
        return;
      }
      const activeFilter = filter ?? statusFilterRef.current;
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
        setForbidden(false);
      }
      try {
        const [dash, incs, mems] = await Promise.all([
          apiClient.getOrgDashboard(orgId),
          apiClient.listOrgIncidents(orgId, activeFilter === "all" ? undefined : activeFilter),
          apiClient.listOrgMembers(orgId),
        ]);
        setDashboard(dash);
        setIncidents(incs);
        setMembers(mems);
      } catch (err) {
        if (silent && !(err instanceof ApiError && err.status === 403)) return;
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
        } else {
          setErrorMsg(err instanceof ApiError ? err.message : "Chưa tải được dữ liệu tổ chức.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orgId]
  );

  useEffect(() => {
    setUnauthorizedHandler(() => router.replace("/dang-nhap"));
    setIsOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    void loadAll();
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      setUnauthorizedHandler(null);
    };
  }, [loadAll, router]);

  useEffect(() => {
    if (!isOnline || forbidden) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadAll(undefined, true);
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [forbidden, isOnline, loadAll]);

  const handleFilterChange = async (next: IncidentStatus | "all") => {
    statusFilterRef.current = next;
    setStatusFilter(next);
    if (!Number.isInteger(orgId) || orgId <= 0) return;
    try {
      const incs = await apiClient.listOrgIncidents(orgId, next === "all" ? undefined : next);
      setIncidents(incs);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa tải được danh sách sự cố.");
    }
  };

  const offlineRoomsCount = dashboard
    ? dashboard.rooms.filter((r) => Boolean(r.hub_serial_code) && !r.hub_is_online).length
    : 0;

  return (
    <div className="relative z-10 min-h-dvh bg-transparent text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto max-w-5xl px-4 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-ink truncate">
              {dashboard?.organization.name ?? "Bảng điều khiển tổ chức"}
            </h1>
            <p className="text-xs text-ink-muted truncate">
              Cổng giám sát B2B · Mã #{Number.isFinite(orgId) ? orgId : "?"}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/orgs"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-btn border border-border bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-bg-muted"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Danh sách tổ chức</span>
            </Link>
            {!forbidden ? (
              <TouchButton variant="secondary" onClick={() => void loadAll(statusFilter)}>
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                <span>Làm mới</span>
              </TouchButton>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-5">
        {!isOnline || offlineRoomsCount > 0 ? (
          <div
            role="status"
            className="rounded-subcard border border-warn/40 bg-warn-soft px-4 py-3 flex items-center gap-2.5 text-sm text-ink"
          >
            <WifiOff aria-hidden="true" className="h-5 w-5 text-warn shrink-0" />
            <span>
              {!isOnline
                ? "Thiết bị đang mất kết nối mạng. Bảng giám sát chưa cập nhật thời gian thực."
                : `Có ${offlineRoomsCount} phòng đang mất tín hiệu Hub quá 300 giây. Không hiển thị trạng thái an toàn cho các phòng này.`}
            </span>
          </div>
        ) : null}

        {loading ? (
          <SkeletonList rows={3} />
        ) : forbidden ? (
          <section role="alert" className="lumo-card p-6 sm:p-8 space-y-4 text-center flex flex-col items-center">
            <div className="h-12 w-12 rounded-full bg-danger-soft text-danger flex items-center justify-center">
              <ShieldAlert aria-hidden="true" className="h-6 w-6" />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-xl font-bold text-ink">403 · Không có quyền truy cập tổ chức</h2>
              <p className="text-sm text-ink-secondary">
                Tài khoản hiện tại không phải thành viên của tổ chức này.
              </p>
            </div>
            <TouchButton onClick={() => router.replace("/orgs")}>Quay về danh sách tổ chức</TouchButton>
          </section>
        ) : errorMsg ? (
          <ErrorStateCard message={errorMsg} onRetry={() => void loadAll(statusFilter)} />
        ) : dashboard ? (
          <>
            <section className="grid gap-3 grid-cols-2 sm:grid-cols-4">
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">Tổng số phòng</p>
                <p className="text-2xl font-bold text-ink tabular-nums">{dashboard.total_rooms}</p>
              </div>
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">Hub trực tuyến</p>
                <p className="text-2xl font-bold text-safe tabular-nums">
                  {dashboard.online_hubs} / {dashboard.total_rooms}
                </p>
              </div>
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">Sự cố mở / kiểm tra</p>
                <p className="text-2xl font-bold text-danger tabular-nums">
                  {dashboard.open_incidents} / {dashboard.checking_incidents}
                </p>
              </div>
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">Đã check-in hôm nay</p>
                <p className="text-2xl font-bold text-ink tabular-nums">
                  {dashboard.checked_in_today_rooms}
                </p>
              </div>
            </section>

            <nav aria-label="Điều hướng bảng tổ chức" className="flex flex-wrap gap-2">
              {([
                ["rooms", `Phòng / Hộ (${dashboard.rooms.length})`],
                ["incidents", `Sự cố (${incidents.length})`],
                ["members", `Nhân sự & Cấu hình (${members.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`min-h-[44px] rounded-btn px-4 text-sm font-semibold border transition-colors ${
                    tab === key
                      ? "border-accent bg-accent text-white"
                      : "border-border bg-surface text-ink-secondary hover:bg-bg-muted"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            {tab === "rooms" ? (
              <OrgRoomsPanel
                orgId={dashboard.organization.id}
                myRole={dashboard.organization.my_role}
                rooms={dashboard.rooms}
                onChanged={() => loadAll(statusFilter)}
              />
            ) : tab === "incidents" ? (
              <OrgIncidentsPanel
                orgId={dashboard.organization.id}
                myRole={dashboard.organization.my_role}
                incidents={incidents}
                statusFilter={statusFilter}
                onFilterChange={handleFilterChange}
                onChanged={() => loadAll(statusFilter)}
              />
            ) : (
              <OrgMembersPanel
                org={dashboard.organization}
                members={members}
                onChanged={() => loadAll(statusFilter)}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
