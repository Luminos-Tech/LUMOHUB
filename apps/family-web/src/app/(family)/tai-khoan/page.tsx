"use client";

import React from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowLeft, Monitor, Moon, Sun } from "lucide-react";
import type { ThemeMode } from "@lumohub/family-shared";
import { useFamilyStore } from "@/store/family-store";
import { useTheme } from "@/components/theme/ThemeProvider";
import { SkeletonList } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { ProfileFormCard } from "@/app/(family)/tai-khoan/_components/ProfileFormCard";
import { PasswordFormCard } from "@/app/(family)/tai-khoan/_components/PasswordFormCard";
import { SessionsCard } from "@/app/(family)/thiet-bi/_components/SessionsCard";

const THEME_CHOICES: Array<{ value: ThemeMode; label: string; desc: string; icon: React.ReactNode }> = [
  {
    value: "light",
    label: "Sáng Luminos",
    desc: "Nền xanh da trời sáng nhẹ, chữ xanh đậm rõ nét (Mặc định)",
    icon: <Sun aria-hidden="true" className="h-4 w-4 text-warn-ink" />,
  },
  {
    value: "dark",
    label: "Tối Sapphire",
    desc: "Nền xanh đêm dịu mắt vào buổi tối, độ tương phản cao",
    icon: <Moon aria-hidden="true" className="h-4 w-4 text-accent-ink" />,
  },
  {
    value: "system",
    label: "Theo thiết bị",
    desc: "Tự động đổi sáng hoặc tối theo cài đặt của máy",
    icon: <Monitor aria-hidden="true" className="h-4 w-4 text-ink-secondary" />,
  },
];

export default function TaiKhoanPage() {
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const user = useFamilyStore((s) => s.user);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const { mode, setMode } = useTheme();

  if (loadingBootstrap && !user) {
    return (
      <div className="max-w-3xl mx-auto">
        <SkeletonList rows={3} />
      </div>
    );
  }

  if (errorMessage && !user) {
    return (
      <div className="max-w-3xl mx-auto">
        <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-[22px] font-bold text-ink leading-snug text-balance">
            Tài khoản cá nhân
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Cập nhật tên gọi, giao diện hiển thị, mật khẩu và các thiết bị đã đăng nhập.
          </p>
        </div>

        <Link
          href="/binh-an"
          className="lumo-pressable min-h-[38px] inline-flex items-center gap-1.5 rounded-btn border border-border bg-surface px-3 text-xs sm:text-sm font-semibold text-ink hover:bg-bg-muted whitespace-nowrap shrink-0"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Về Bình An</span>
        </Link>
      </div>

      <section className="lumo-card p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-ink">Giao diện hiển thị</h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Chọn chế độ màu phù hợp với mắt bạn; có thể đổi nhanh bất cứ lúc nào ở thanh trên cùng.
          </p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {THEME_CHOICES.map((opt) => {
            const active = mode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(opt.value)}
                className={clsx(
                  "lumo-pressable min-h-[64px] rounded-subcard border p-3 text-left flex flex-col gap-1 transition-colors",
                  active
                    ? "border-accent bg-accent-soft"
                    : "border-border bg-surface-elevated hover:border-border-strong"
                )}
              >
                <div className="flex items-center gap-2">
                  {opt.icon}
                  <span className={clsx("text-sm font-bold", active ? "text-accent-ink" : "text-ink")}>
                    {opt.label}
                  </span>
                </div>
                <span className="text-[11px] text-ink-secondary leading-snug">{opt.desc}</span>
              </button>
            );
          })}
        </div>
      </section>

      <ProfileFormCard />
      <PasswordFormCard />
      <SessionsCard />
    </div>
  );
}
