"use client";

import { OrgJoinRequestSchema } from "@lumohub/family-shared";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, ChevronRight, Plus, RefreshCw, WifiOff } from "lucide-react";
import type { OrganizationRead } from "@lumohub/family-shared";
import { apiClient, ApiError, setUnauthorizedHandler } from "@/lib/api-client";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { CreateOrgForm } from "@/app/(orgs)/orgs/_components/CreateOrgForm";
import { ORG_TYPE_LABELS, ROLE_LABELS } from "@/app/(orgs)/orgs/_components/org-labels";

export default function OrgsListPage() {
  const router = useRouter();
  const [orgs, setOrgs] = useState<OrganizationRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const loadOrgs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiClient.listOrgs();
      setOrgs(data);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Chưa tải được danh sách tổ chức."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => router.replace("/dang-nhap"));
    setIsOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    void loadOrgs();
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      setUnauthorizedHandler(null);
    };
  }, [loadOrgs, router]);

  async function joinOrganization(event: React.FormEvent) {
    event.preventDefault();
    if (joining) return;
    const invite = OrgJoinRequestSchema.safeParse({ invite_code: inviteCode });
    if (!invite.success) { setJoinError("Vui lòng nhập mã mời tổ chức."); return; }
    setJoining(true);
    setJoinError(null);
    try {
      const org = await apiClient.joinOrg(invite.data.invite_code);
      router.push(`/orgs/${org.id}`);
    } catch (error) {
      setJoinError(error instanceof ApiError ? error.message : "Chưa thể tham gia tổ chức.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="relative z-10 min-h-dvh bg-transparent text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto max-w-5xl px-4 h-16 flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h1 className="text-lg font-bold text-ink truncate">
              Cổng Tổ chức & Viện dưỡng lão
            </h1>
            <p className="text-xs text-ink-muted truncate">
              Giám sát đa phòng B2B tách biệt khỏi giao diện gia đình
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/binh-an"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-btn border border-border bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-bg-muted"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Về Gia đình</span>
            </Link>
            <TouchButton variant="primary" onClick={() => setShowForm((v) => !v)}>
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>Tạo tổ chức</span>
            </TouchButton>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-5">
        {!isOnline ? (
          <div
            role="status"
            className="rounded-subcard border border-warn/40 bg-warn-soft px-4 py-3 flex items-center gap-2.5 text-sm text-ink"
          >
            <WifiOff aria-hidden="true" className="h-5 w-5 text-warn shrink-0" />
            <span>Thiết bị đang mất kết nối mạng. Dữ liệu đa phòng có thể không kịp thời.</span>
          </div>
        ) : null}

        <form onSubmit={(event) => void joinOrganization(event)} className="lumo-card p-4 flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-[180px] text-sm font-semibold text-ink">
            Mã mời tổ chức
            <input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} maxLength={256} required
              className="block w-full min-h-[44px] mt-1 rounded-subcard border border-border bg-surface px-3" />
          </label>
          <TouchButton type="submit" loading={joining}>Tham gia tổ chức</TouchButton>
          {joinError ? <p role="alert" className="basis-full text-sm text-danger">{joinError}</p> : null}
        </form>

        {showForm ? (
          <CreateOrgForm
            onClose={() => setShowForm(false)}
            onCreated={(id) => {
              setShowForm(false);
              router.push(`/orgs/${id}`);
            }}
          />
        ) : null}

        {loading ? (
          <SkeletonList rows={3} />
        ) : errorMsg ? (
          <ErrorStateCard message={errorMsg} onRetry={() => void loadOrgs()} />
        ) : orgs.length === 0 ? (
          <EmptyStateCard
            icon={<Building2 aria-hidden="true" className="h-6 w-6" />}
            title="Chưa tham gia tổ chức B2B nào"
            description="Tạo tổ chức mới hoặc liên hệ quản trị viên cơ sở để được cấp quyền nhân sự trực ca."
            ctaLabel="Tạo tổ chức đầu tiên"
            onAction={() => setShowForm(true)}
          />
        ) : (
          <section className="grid gap-3 sm:grid-cols-2">
            {orgs.map((org) => (
              <Link
                key={org.id}
                href={`/orgs/${org.id}`}
                className="lumo-card lumo-pressable p-5 flex flex-col justify-between gap-3 hover:border-accent"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-bold text-ink">{org.name}</h2>
                    <StatusBadge
                      tone={org.is_active ? "accent" : "offline"}
                      label={org.my_role ? ROLE_LABELS[org.my_role] : "Thành viên"}
                    />
                  </div>
                  <p className="text-sm text-ink-secondary">
                    {ORG_TYPE_LABELS[org.org_type]} · <span className="font-mono text-xs">{org.slug}</span>
                  </p>
                  {org.address ? (
                    <p className="text-xs text-ink-muted">{org.address}</p>
                  ) : null}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border text-sm font-semibold text-accent">
                  <span>Mở bảng giám sát đa phòng</span>
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </div>
              </Link>
            ))}
          </section>
        )}

        <div className="flex justify-end">
          <TouchButton variant="ghost" onClick={() => void loadOrgs()}>
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            <span>Tải lại danh sách</span>
          </TouchButton>
        </div>
      </main>
    </div>
  );
}
