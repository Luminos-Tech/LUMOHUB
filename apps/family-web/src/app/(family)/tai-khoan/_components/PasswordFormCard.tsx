"use client";

import React, { useState } from "react";
import { KeyRound } from "lucide-react";
import { PasswordChangeRequestSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { hapticFeedback } from "@/lib/haptics";
import { pushToast } from "@/stores/ui-store";
import { TouchButton } from "@/components/ui/TouchButton";

export function PasswordFormCard({ embedded = false, onSaved }: { embedded?: boolean; onSaved?: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPassword !== confirmPassword) {
      setErrorMsg("Mật khẩu xác nhận chưa trùng khớp.");
      return;
    }
    const parsed = PasswordChangeRequestSchema.safeParse({
      current_password: currentPassword,
      new_password: newPassword,
      revoke_other_sessions: revokeOthers,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Mật khẩu mới chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.changePassword(parsed.data);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      hapticFeedback.success();
      pushToast("Đã đổi mật khẩu", "success");
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa thể đổi mật khẩu lúc này.");
    } finally {
      setBusy(false);
    }
  };

  const body = (
    <form onSubmit={(e) => void handleSubmit(e)} className="divide-y divide-border">
      <div className="pb-3.5 space-y-2.5">
        <div>
          <label htmlFor="pw-current" className="block text-xs font-semibold text-ink-secondary mb-1">
            Mật khẩu hiện tại
          </label>
          <input
            id="pw-current"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label htmlFor="pw-new" className="block text-xs font-semibold text-ink-secondary mb-1">
              Mật khẩu mới
            </label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Từ 8 ký tự"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="pw-confirm" className="block text-xs font-semibold text-ink-secondary mb-1">
              Xác nhận mật khẩu
            </label>
            <input
              id="pw-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
            />
          </div>
        </div>
      </div>

      <label className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium text-ink">
        <span>Đăng xuất thiết bị khác</span>
        <input
          type="checkbox"
          checked={revokeOthers}
          onChange={(e) => setRevokeOthers(e.target.checked)}
          className="h-4 w-4 rounded border-border accent-[var(--color-accent)]"
        />
      </label>

      {errorMsg ? (
        <div className="py-2.5">
          <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-danger-ink">
            {errorMsg}
          </p>
        </div>
      ) : null}

      <div className="pt-3.5 flex justify-end">
        <TouchButton size="sm" type="submit" variant={embedded ? "primary" : "secondary"} loading={busy}>
          Lưu
        </TouchButton>
      </div>
    </form>
  );

  if (embedded) return body;

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2.5">
        <KeyRound aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-ink">Đổi mật khẩu</h2>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Dùng tối thiểu 8 ký tự và giữ mật khẩu riêng cho gia đình.
          </p>
        </div>
      </div>

      {body}
    </section>
  );
}
