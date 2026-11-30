"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { ProfileFormCard } from "@/app/(family)/tai-khoan/_components/ProfileFormCard";
import { PasswordFormCard } from "@/app/(family)/tai-khoan/_components/PasswordFormCard";
import { SessionsCard } from "@/app/(family)/thiet-bi/_components/SessionsCard";

export default function TaiKhoanPage() {
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const user = useFamilyStore((s) => s.user);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);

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
            Cập nhật tên gọi, số điện thoại liên hệ, mật khẩu và các thiết bị đã đăng nhập.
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

      <ProfileFormCard />
      <PasswordFormCard />
      <SessionsCard />
    </div>
  );
}
