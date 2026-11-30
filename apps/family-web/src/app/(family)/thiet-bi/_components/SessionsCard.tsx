"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { SessionItem } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";
import { TouchButton } from "@/components/ui/TouchButton";

export function SessionsCard() {
  const router = useRouter();
  const user = useFamilyStore((s) => s.user);
  const reset = useFamilyStore((s) => s.reset);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSessions = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await apiClient.listSessions();
      setSessions(list);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa tải được danh sách phiên.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleRevoke = async (id: number) => {
    try {
      await apiClient.revokeSession(id);
      await loadSessions();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể thu hồi phiên.");
    }
  };

  const handleLogout = async () => {
    await apiClient.logout().catch(() => {});
    reset();
    router.replace("/dang-nhap");
  };

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-accent shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-base font-bold text-ink">
              Tài khoản & Phiên đăng nhập
            </h2>
            <p className="text-xs sm:text-sm text-ink-secondary truncate">
              {user ? `${user.full_name} (${user.email})` : "Đang xác thực tài khoản"}
            </p>
          </div>
        </div>
        <TouchButton variant="secondary" size="sm" className="min-h-[40px]" onClick={() => void handleLogout()}>
          <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Đăng xuất</span>
        </TouchButton>
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Đang tải các phiên đang hoạt động...</p>
      ) : errorMsg ? (
        <p role="alert" className="text-sm text-danger">{errorMsg}</p>
      ) : sessions.length === 0 ? (
        <p className="text-sm text-ink-muted">Không có phiên hoạt động nào khác.</p>
      ) : (
        <ul className="divide-y divide-border">
          {sessions.map((s) => (
            <li key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-ink truncate">
                  {s.device_name || s.platform.toUpperCase()} · {s.ip_prefix || "Nội bộ"}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  Đăng nhập lúc {formatTimeHHMM(s.created_at)}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Đăng xuất phiên ${s.device_name || s.platform}`}
                onClick={() => void handleRevoke(s.id)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-btn text-danger hover:bg-danger-soft"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
