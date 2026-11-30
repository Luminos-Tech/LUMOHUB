"use client";

import React, { useState } from "react";
import { Lock, Search, Unlock } from "lucide-react";
import {
  AdminUserPatchSchema,
  type AdminUserRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatShortDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface AdminUsersSectionProps {
  users: AdminUserRead[];
  currentUserId: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => Promise<void>;
  onUpdated: () => Promise<void>;
}

export function AdminUsersSection({
  users,
  currentUserId,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onUpdated,
}: AdminUsersSectionProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handlePatch = async (
    user: AdminUserRead,
    patch: { role?: "user" | "admin"; is_active?: boolean }
  ) => {
    const parsed = AdminUserPatchSchema.safeParse(patch);
    if (!parsed.success) return;
    setBusyId(user.id);
    setFeedback(null);
    try {
      await apiClient.patchAdminUser(user.id, parsed.data);
      await onUpdated();
      setFeedback({ type: "ok", msg: `Đã cập nhật tài khoản ${user.email}.` });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa cập nhật được tài khoản.",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lumo-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink">Quản lý tài khoản ({users.length})</h2>
          <p className="text-sm text-ink-secondary">
            Khóa hoặc mở khóa tài khoản sẽ thu hồi tức thì toàn bộ phiên REST và WebSocket đang mở.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSearchSubmit();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <label htmlFor="admin-user-search" className="sr-only">
            Tìm email hoặc tên người dùng
          </label>
          <input
            id="admin-user-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm email hoặc họ tên..."
            className="min-h-[44px] w-60 rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          />
          <TouchButton type="submit" variant="secondary">
            <Search aria-hidden="true" className="h-4 w-4" />
            <span>Tìm</span>
          </TouchButton>
        </form>
      </div>

      {feedback ? (
        <p
          role="status"
          className={feedback.type === "ok" ? "text-sm font-semibold text-safe" : "text-sm font-semibold text-danger"}
        >
          {feedback.msg}
        </p>
      ) : null}

      {users.length === 0 ? (
        <p className="text-sm text-ink-muted py-3">Không có tài khoản nào khớp từ khóa.</p>
      ) : (
        <div className="divide-y divide-border">
          {users.map((u) => {
            const isSelf = u.id === currentUserId;
            return (
              <div
                key={u.id}
                className="py-3.5 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-ink">{u.full_name}</span>
                    <StatusBadge
                      tone={u.is_active ? "safe" : "danger"}
                      label={u.is_active ? "Đang hoạt động" : "Đã khóa"}
                    />
                    <StatusBadge
                      tone={u.role === "admin" ? "accent" : "offline"}
                      label={u.role === "admin" ? "admin" : "user"}
                    />
                  </div>
                  <p className="text-sm text-ink-secondary tabular-nums">
                    {u.email} · ID #{u.id} · {u.active_sessions} phiên · Tạo {formatShortDate(u.created_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Vai trò của ${u.email}`}
                    value={u.role === "admin" ? "admin" : "user"}
                    disabled={busyId === u.id || isSelf}
                    onChange={(e) =>
                      void handlePatch(u, { role: e.target.value as "user" | "admin" })
                    }
                    className="min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm font-semibold text-ink disabled:opacity-55"
                  >
                    <option value="user">user</option>
                    <option value="admin">admin</option>
                  </select>

                  <TouchButton
                    variant={u.is_active ? "secondary" : "primary"}
                    disabled={busyId === u.id || isSelf}
                    onClick={() => void handlePatch(u, { is_active: !u.is_active })}
                  >
                    {u.is_active ? (
                      <>
                        <Lock aria-hidden="true" className="h-4 w-4 text-danger" />
                        <span className="text-danger">Khóa tài khoản</span>
                      </>
                    ) : (
                      <>
                        <Unlock aria-hidden="true" className="h-4 w-4" />
                        <span>Mở khóa</span>
                      </>
                    )}
                  </TouchButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
