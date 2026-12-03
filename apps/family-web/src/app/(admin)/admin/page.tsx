"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw, ShieldAlert } from "lucide-react";
import type {
  AdminHubRead,
  AdminOverviewRead,
  AdminUserRead,
  AuthMe,
} from "@lumohub/family-shared";
import { apiClient, ApiError, setUnauthorizedHandler } from "@/lib/api-client";
import { SkeletonList } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { AdminHubsSection } from "@/app/(admin)/admin/_components/AdminHubsSection";
import { AdminUsersSection } from "@/app/(admin)/admin/_components/AdminUsersSection";
import { AdminAuditLogsCard } from "@/app/(admin)/admin/_components/AdminAuditLogsCard";

export default function AdminPortalPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthMe | null>(null);
  const [overview, setOverview] = useState<AdminOverviewRead | null>(null);
  const [users, setUsers] = useState<AdminUserRead[]>([]);
  const [hubs, setHubs] = useState<AdminHubRead[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async (q?: string) => {
    setLoading(true);
    setErrorMsg(null);
    setForbidden(false);
    try {
      const profile = await apiClient.getMe();
      setMe(profile);
      if (profile.role !== "admin") {
        setForbidden(true);
        return;
      }
      const [ov, usr, hbs] = await Promise.all([
        apiClient.getAdminOverview(),
        apiClient.listAdminUsers({ q }),
        apiClient.listAdminHubs(),
      ]);
      setOverview(ov);
      setUsers(usr);
      setHubs(hbs);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setForbidden(true);
      } else {
        setErrorMsg(
          err instanceof ApiError ? err.message : "Chưa tải được bảng điều khiển kỹ thuật."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => router.replace("/dang-nhap"));
    void loadAll();
    return () => setUnauthorizedHandler(null);
  }, [loadAll, router]);

  return (
    <div className="relative z-10 min-h-dvh bg-transparent text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto max-w-5xl px-4 h-16 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h1 className="text-lg font-bold text-ink">Quản trị kỹ thuật LUMO</h1>
            <p className="text-xs text-ink-muted">Khu vực nội bộ tách biệt khỏi ứng dụng gia đình</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/binh-an"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-btn border border-border bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-bg-muted"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Về Gia đình</span>
            </Link>
            {!forbidden ? (
              <TouchButton variant="secondary" onClick={() => void loadAll(searchQuery)}>
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                <span>Làm mới</span>
              </TouchButton>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-5">
        {loading ? (
          <SkeletonList rows={3} />
        ) : forbidden ? (
          <section role="alert" className="lumo-card p-6 sm:p-8 space-y-4 text-center flex flex-col items-center">
            <div className="h-12 w-12 rounded-full bg-danger-soft text-danger flex items-center justify-center">
              <ShieldAlert aria-hidden="true" className="h-6 w-6" />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-xl font-bold text-ink">403 · Khu vực dành riêng cho kỹ thuật viên</h2>
              <p className="text-sm text-ink-secondary">
                Tài khoản hiện tại không có quyền quản trị hệ thống. Bạn có thể quay về giao diện gia đình.
              </p>
            </div>
            <TouchButton onClick={() => router.replace("/binh-an")}>
              Quay về màn hình Bình An
            </TouchButton>
          </section>
        ) : errorMsg ? (
          <ErrorStateCard message={errorMsg} onRetry={() => void loadAll(searchQuery)} />
        ) : overview && me ? (
          <>
            <section className="grid gap-3 sm:grid-cols-4">
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">Người dùng hoạt động</p>
                <p className="text-2xl font-bold text-ink tabular-nums">
                  {overview.active_users} / {overview.users_total}
                </p>
              </div>
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">LUMO Hub trực tuyến</p>
                <p className="text-2xl font-bold text-safe tabular-nums">
                  {overview.hubs_online} / {overview.hubs_total}
                </p>
              </div>
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">Hộ gia đình / Band v2</p>
                <p className="text-2xl font-bold text-ink tabular-nums">
                  {overview.households_total} · {overview.bands_total}
                </p>
              </div>
              <div className="lumo-card p-4 space-y-1">
                <p className="text-xs font-semibold text-ink-muted">Sự cố mở / đang kiểm tra</p>
                <p className="text-2xl font-bold text-warn tabular-nums">
                  {overview.open_incidents} / {overview.checking_incidents}
                </p>
              </div>
            </section>

            <AdminHubsSection hubs={hubs} onChanged={() => loadAll(searchQuery)} />

            <AdminUsersSection
              users={users}
              currentUserId={me.id}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSearchSubmit={() => loadAll(searchQuery)}
              onUpdated={() => loadAll(searchQuery)}
            />

            <AdminAuditLogsCard logs={overview.recent_audit_logs} />
          </>
        ) : null}
      </main>
    </div>
  );
}
