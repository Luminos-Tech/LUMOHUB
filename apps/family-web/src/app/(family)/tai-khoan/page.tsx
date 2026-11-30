"use client";

import React from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowLeft, Check, Monitor, Moon, Sun } from "lucide-react";
import type { ThemeMode } from "@lumohub/family-shared";
import { useFamilyStore } from "@/store/family-store";
import { useTheme } from "@/components/theme/ThemeProvider";
import { SkeletonList } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ProfileFormCard } from "@/app/(family)/tai-khoan/_components/ProfileFormCard";
import { PasswordFormCard } from "@/app/(family)/tai-khoan/_components/PasswordFormCard";
import { SessionsCard } from "@/app/(family)/thiet-bi/_components/SessionsCard";

const THEME_CHOICES: {
  value: ThemeMode;
  label: string;
  desc: string;
  swatchClass: string;
  icon: React.ReactNode;
}[] = [
  {
    value: "light",
    label: "Sáng Luminos",
    desc: "Nền trời sáng dịu, dễ đọc ban ngày (Mặc định)",
    swatchClass: "lumo-swatch-light",
    icon: <Sun aria-hidden="true" className="h-4 w-4 text-warn-ink" />,
  },
  {
    value: "dark",
    label: "Tối Sapphire",
    desc: "Nền xanh đêm dịu mắt khi xem buổi tối",
    swatchClass: "lumo-swatch-dark",
    icon: <Moon aria-hidden="true" className="h-4 w-4 text-accent-ink" />,
  },
  {
    value: "system",
    label: "Theo thiết bị",
    desc: "Tự động đổi sáng/tối theo máy của bạn",
    swatchClass: "lumo-swatch-system",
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
    return <SkeletonList rows={3} />;
  }

  if (errorMessage && !user) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="lumo-card lumo-hero-ambient p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar fullName={user?.full_name} size="md" active />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug truncate">
                {user?.full_name || "Tài khoản cá nhân"}
              </h1>
              <StatusBadge
                tone="accent"
                label={user?.role === "admin" ? "Quản trị viên" : "Tài khoản gia đình"}
              />
            </div>
            <p className="text-xs sm:text-sm text-ink-secondary truncate">
              {user?.email || "--"} · Quản lý giao diện, bảo mật và các thiết bị đã đăng nhập
            </p>
          </div>
        </div>

        <Link
          href="/binh-an"
          className="lumo-pressable min-h-[38px] inline-flex items-center gap-1.5 rounded-btn border border-border bg-surface px-3 text-xs sm:text-sm font-semibold text-ink hover:bg-bg-muted whitespace-nowrap shrink-0"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Về Bình An</span>
        </Link>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <section className="lumo-card p-4 sm:p-5 space-y-3.5">
            <div>
              <h2 className="text-[15px] sm:text-base font-bold text-ink">Giao diện hiển thị</h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                Chọn chủ đề phù hợp với mắt bạn; cũng có thể đổi nhanh 1 chạm ngay trên thanh tiêu đề.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {THEME_CHOICES.map((opt) => {
                const active = mode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMode(opt.value)}
                    className={clsx(
                      "lumo-pressable rounded-subcard border p-3 text-left flex flex-col gap-2.5 transition-colors",
                      active
                        ? "border-accent bg-accent-soft/55"
                        : "border-border bg-surface-elevated hover:border-border-strong"
                    )}
                  >
                    <div className={clsx("h-12 w-full rounded-btn relative overflow-hidden", opt.swatchClass)}>
                      {active ? (
                        <span className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-sm">
                          <Check aria-hidden="true" className="h-3 w-3 stroke-[3]" />
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {opt.icon}
                        <span className={clsx("text-sm font-bold", active ? "text-accent-ink" : "text-ink")}>
                          {opt.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-secondary leading-snug">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <ProfileFormCard />
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-5">
          <PasswordFormCard />
          <SessionsCard />
        </div>
      </div>
    </div>
  );
}
