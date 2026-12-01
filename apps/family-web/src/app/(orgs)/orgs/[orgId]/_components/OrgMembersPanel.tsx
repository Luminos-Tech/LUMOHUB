"use client";

import React, { useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import {
  OrgInviteRequestSchema,
  type OrgMemberRead,
  type OrgRole,
  type OrganizationRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatShortDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { OrgSettingsCard } from "@/app/(orgs)/orgs/[orgId]/_components/OrgSettingsCard";
import { ROLE_LABELS } from "@/app/(orgs)/orgs/_components/org-labels";

interface OrgMembersPanelProps {
  org: OrganizationRead;
  members: OrgMemberRead[];
  onChanged: () => Promise<void>;
}

export function OrgMembersPanel({ org, members, onChanged }: OrgMembersPanelProps) {
  const isOrgAdmin = org.my_role === "org_admin";
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [newRole, setNewRole] = useState<OrgRole>("care_staff");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = OrgInviteRequestSchema.safeParse({ email: identifier, role: newRole });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Thông tin nhân sự chưa hợp lệ." });
      return;
    }
    setBusyKey("add");
    try {
      const invite = await apiClient.createOrgInvite(org.id, parsed.data);
      setCode(invite.invite_code);
      setIdentifier("");
      setFeedback({ type: "ok", msg: "Đã tạo mã mời. Gửi mã cho người có email trên lời mời." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa thể thêm nhân sự." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRoleUpdate = async (m: OrgMemberRead, role: OrgRole) => {
    setBusyKey(`role-${m.user_id}`);
    setFeedback(null);
    try {
      await apiClient.upsertOrgMember(org.id, { user_id: m.user_id, role });
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã đổi quyền của ${m.full_name} thành ${ROLE_LABELS[role]}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể đổi quyền nhân sự." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (m: OrgMemberRead) => {
    setBusyKey(`del-${m.user_id}`);
    setFeedback(null);
    try {
      await apiClient.removeOrgMember(org.id, m.user_id);
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã gỡ ${m.full_name} khỏi tổ chức.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể gỡ nhân sự này." });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="space-y-4">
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

      <div className="lumo-card p-5 space-y-4">
        <h2 className="text-base font-bold text-ink">Nhân sự trực thuộc ({members.length})</h2>
        {isOrgAdmin ? (
          <form onSubmit={(e) => void handleAddMember(e)} className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[200px]">
              <label htmlFor="member-ident" className="block text-xs font-semibold text-ink-muted mb-1">
                Email người được mời
              </label>
              <input
                id="member-ident"
                type="email"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="dieuduong@example.com"
                className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="member-role" className="block text-xs font-semibold text-ink-muted mb-1">
                Vai trò
              </label>
              <select
                id="member-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as OrgRole)}
                className="min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
              >
                {Object.entries(ROLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <TouchButton type="submit" loading={busyKey === "add"}>
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              <span>Tạo mã mời</span>
            </TouchButton>
          </form>
        ) : null}

        {code && isOrgAdmin ? (
          <div className="lumo-subcard p-3 flex flex-wrap gap-3 items-center">
            <code>{code}</code>
            <TouchButton variant="secondary" onClick={() => void navigator.clipboard.writeText(code).catch(() => {})}>Sao chép</TouchButton>
          </div>
        ) : null}

        <div className="space-y-2">
          {members.map((m) => (
            <div
              key={m.user_id}
              className="lumo-subcard p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-ink">{m.full_name}</p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {m.email} · ID #{m.user_id} · Tham gia {formatShortDate(m.joined_at)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isOrgAdmin ? (
                  <>
                    <select
                      aria-label={`Vai trò của ${m.full_name}`}
                      value={m.role}
                      disabled={busyKey === `role-${m.user_id}`}
                      onChange={(e) => void handleRoleUpdate(m, e.target.value as OrgRole)}
                      className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm text-ink"
                    >
                      {Object.entries(ROLE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <TouchButton
                      variant="ghost"
                      loading={busyKey === `del-${m.user_id}`}
                      onClick={() => void handleRemove(m)}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4 text-danger" />
                      <span>Gỡ</span>
                    </TouchButton>
                  </>
                ) : (
                  <StatusBadge tone="accent" label={ROLE_LABELS[m.role]} />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {isOrgAdmin ? (
        <OrgSettingsCard org={org} onChanged={onChanged} onFeedback={setFeedback} />
      ) : null}
    </section>
  );
}
