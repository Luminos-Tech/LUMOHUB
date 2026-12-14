"use client";

import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { ProfileUpdateSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { UserAvatar } from "@/components/ui/UserAvatar";

export function ProfileFormCard({ embedded = false }: { embedded?: boolean }) {
  const user = useFamilyStore((s) => s.user);
  const setUser = useFamilyStore((s) => s.setUser);

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    setFullName(user?.full_name ?? "");
    setPhone(user?.phone ?? "");
  }, [user?.full_name, user?.phone]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = ProfileUpdateSchema.safeParse({
      full_name: fullName,
      phone: phone.trim() || null,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Thông tin hồ sơ chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      const updated = await apiClient.updateProfile(parsed.data);
      setUser(updated);
      setFeedback({ type: "ok", msg: "Đã cập nhật hồ sơ cá nhân." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa lưu được hồ sơ." });
    } finally {
      setBusy(false);
    }
  };

  const formNode = (
    <form onSubmit={(e) => void handleSave(e)} className={embedded ? "space-y-3" : "space-y-3 pt-2 border-t border-border"}>
      <div className="rounded-2xl bg-bg-muted/55 p-3.5 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-fullname" className="block text-xs font-semibold text-ink-secondary mb-1">
            Họ và tên
          </label>
          <input
            id="profile-fullname"
            type="text"
            required
            maxLength={120}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="profile-phone" className="block text-xs font-semibold text-ink-secondary mb-1">
            Số điện thoại
          </label>
          <input
            id="profile-phone"
            type="tel"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="VD: 0901234567"
            className="w-full min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm tabular-nums text-ink"
          />
        </div>
      </div>

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "rounded-xl bg-safe-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-safe-ink" : "rounded-xl bg-danger-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-danger-ink"}>
          {feedback.msg}
        </p>
      ) : null}

      <TouchButton type="submit" fullWidth={embedded} loading={busy}>
        <Save aria-hidden="true" className="h-4 w-4" />
        <span>Lưu</span>
      </TouchButton>
    </form>
  );

  if (embedded) return formNode;

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar fullName={user?.full_name} size="md" />
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-base font-bold text-ink truncate">
              {user?.full_name || "Người dùng LUMO"}
            </h2>
            <p className="text-xs sm:text-sm text-ink-secondary truncate">{user?.email || "--"}</p>
          </div>
        </div>
        <StatusBadge
          tone="accent"
          label={user?.role === "admin" ? "Quản trị viên" : "Tài khoản gia đình"}
        />
      </div>

      {formNode}
    </section>
  );
}
