"use client";

import React, { useState } from "react";
import { KeyRound } from "lucide-react";
import { PasswordChangeRequestSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";

export function PasswordFormCard() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ type: "err", msg: "Mật khẩu xác nhận chưa trùng khớp." });
      return;
    }
    const parsed = PasswordChangeRequestSchema.safeParse({
      current_password: currentPassword,
      new_password: newPassword,
      revoke_other_sessions: revokeOthers,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mật khẩu mới chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.changePassword(parsed.data);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "ok",
        msg:
          res.revoked_sessions > 0
            ? `Đã đổi mật khẩu và đăng xuất ${res.revoked_sessions} phiên trên thiết bị khác.`
            : "Đã cập nhật mật khẩu thành công.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa thể đổi mật khẩu lúc này.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pt-4 border-t border-border lg:pt-0 lg:border-t-0 space-y-4">
      <div className="flex items-center gap-2.5">
        <KeyRound aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-ink">Đổi mật khẩu</h2>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Dùng tối thiểu 8 ký tự và giữ mật khẩu riêng cho gia đình.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div>
          <label htmlFor="pw-current" className="block text-xs sm:text-sm font-semibold text-ink mb-1">
            Mật khẩu hiện tại
          </label>
          <input
            id="pw-current"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="pw-new" className="block text-xs sm:text-sm font-semibold text-ink mb-1">
              Mật khẩu mới (từ 8 ký tự)
            </label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="pw-confirm" className="block text-xs sm:text-sm font-semibold text-ink mb-1">
              Nhập lại mật khẩu mới
            </label>
            <input
              id="pw-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-ink-secondary min-h-[40px]">
          <input
            type="checkbox"
            checked={revokeOthers}
            onChange={(e) => setRevokeOthers(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-[var(--color-accent)]"
          />
          <span>Đăng xuất các thiết bị khác sau khi đổi mật khẩu</span>
        </label>

        {feedback ? (
          <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe-ink" : "text-sm font-semibold text-danger-ink"}>
            {feedback.msg}
          </p>
        ) : null}

        <div>
          <TouchButton type="submit" variant="secondary" loading={busy}>
            Cập nhật mật khẩu
          </TouchButton>
        </div>
      </form>
    </section>
  );
}
