"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Monitor, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { SessionItem } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatShortDate, formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";
import { TouchButton } from "@/components/ui/TouchButton";

function formatSessionNetworkVi(ipPrefix: string | null | undefined): string {
  const raw = ipPrefix?.trim();
  if (!raw) return "Mạng nội bộ";
  if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(raw)) {
    return "Mạng nội bộ";
  }
  return raw;
}

export function SessionsCard({
  embedded = false,
  onCountChange,
}: {
  embedded?: boolean;
  onCountChange?: (count: number) => void;
}) {
  const router = useRouter();
  const user = useFamilyStore((s) => s.user);
  const reset = useFamilyStore((s) => s.reset);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await apiClient.listSessions();
      setSessions(list);
      onCountChangeRef.current?.(list.length);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa tải được danh sách phiên.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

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

  const listNode = loading ? (
    <p className="text-sm text-ink-muted">Đang tải các phiên đang hoạt động...</p>
  ) : errorMsg ? (
    <p role="alert" className="text-sm text-danger-ink">{errorMsg}</p>
  ) : sessions.length === 0 ? (
    <p className="text-sm text-ink-muted">Không có phiên hoạt động nào khác.</p>
  ) : (
    <ul className={embedded ? "divide-y divide-border rounded-2xl bg-bg-muted/55 px-3.5" : "divide-y divide-border"}>
      {sessions.slice(0, 6).map((s) => {
        const isMobile = s.platform === "ios" || s.platform === "android";
        return (
          <li key={s.id} className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-3 min-w-0">
              {isMobile ? (
                <Smartphone aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
              ) : (
                <Monitor aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-ink truncate">
                  {s.device_name || s.platform.toUpperCase()} · {formatSessionNetworkVi(s.ip_prefix)}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {formatShortDate(s.created_at)} · {formatTimeHHMM(s.created_at)}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label={`Đăng xuất phiên ${s.device_name || s.platform}`}
              onClick={() => void handleRevoke(s.id)}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-btn text-danger-ink hover:bg-danger-soft shrink-0"
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );

  if (embedded) return listNode;

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-base font-bold text-ink">
              Phiên đăng nhập ({sessions.length})
            </h2>
            <p className="text-xs text-ink-secondary truncate">
              {user ? `${user.full_name} · Đang bảo mật trên máy chủ` : "Đang xác thực tài khoản"}
            </p>
          </div>
        </div>
        <TouchButton variant="secondary" size="sm" className="min-h-[40px]" onClick={() => void handleLogout()}>
          <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Đăng xuất</span>
        </TouchButton>
      </div>

      {listNode}
    </section>
  );
}

