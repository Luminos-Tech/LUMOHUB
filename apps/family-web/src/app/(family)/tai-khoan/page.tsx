"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { KeyRound, LogOut, Monitor, Moon, ShieldCheck, Sun, User } from "lucide-react";
import type { ThemeMode } from "@lumohub/family-shared";
import { apiClient } from "@/lib/api-client";
import { unregisterCurrentWebPush } from "@/lib/web-push-client";
import { useHubHeroTone } from "@/hooks/useHubHeroTone";
import { useFamilyStore } from "@/stores/family-store";
import { useTheme } from "@/components/theme/ThemeProvider";
import { SkeletonList } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SettingsRow, SettingsSection } from "@/components/ui/SettingsList";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ProfileFormCard } from "@/app/(family)/tai-khoan/_components/ProfileFormCard";
import { PasswordFormCard } from "@/app/(family)/tai-khoan/_components/PasswordFormCard";
import { SessionsCard } from "@/app/(family)/tai-khoan/_components/SessionsCard";

type AccountSheet = "profile" | "password" | "sessions" | null;

const THEME_MODES: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
  { value: "system", label: "Tự động" },
];

const SHEET_META: Record<Exclude<AccountSheet, null>, { title: string }> = {
  profile: { title: "Thông tin cá nhân" },
  password: { title: "Đổi mật khẩu" },
  sessions: { title: "Thiết bị đăng nhập" },
};

export default function TaiKhoanPage() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const user = useFamilyStore((s) => s.user);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const reset = useFamilyStore((s) => s.reset);
  const { mode, setMode } = useTheme();
  const { heroClass } = useHubHeroTone();

  const [activeSheet, setActiveSheet] = useState<AccountSheet>(null);
  const [sessionCount, setSessionCount] = useState<number | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  if (loadingBootstrap && !user) {
    return <SkeletonList rows={3} />;
  }

  if (errorMessage && !user) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await unregisterCurrentWebPush();
      await apiClient.logout().catch(() => {});
      reset();
      router.replace("/dang-nhap");
    } finally {
      setSigningOut(false);
    }
  };

  const roleLabel = user?.role === "admin" ? "Quản trị viên" : "Tài khoản gia đình";
  const profileSummary = user?.phone ? `${user.full_name} · ${user.phone}` : (user?.full_name || "Cập nhật họ tên, SĐT");

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-5">
      <section className={clsx("relative overflow-hidden p-4 sm:p-5 lumo-hero-dark", heroClass)}>
        <HeroWaveBg />
        <div className="relative z-10 flex items-center gap-3.5 min-w-0">
          <UserAvatar fullName={user?.full_name} size="md" onDark />
          <div className="min-w-0 flex-1 space-y-0.5">
            <h1 className="text-xl sm:text-2xl font-bold text-hero-text leading-snug truncate">
              {user?.full_name || "Tài khoản cá nhân"}
            </h1>
            <p className="text-xs sm:text-sm text-hero-subtext truncate">
              {user?.email || "--"} · {roleLabel}
            </p>
          </div>
        </div>
      </section>

      <SettingsSection title="Cài đặt tài khoản">
        <SettingsRow
          icon={<User className="h-4 w-4" />}
          title="Thông tin cá nhân"
          subtitle={profileSummary}
          onClick={() => setActiveSheet("profile")}
        />
        <SettingsRow
          icon={<KeyRound className="h-4 w-4" />}
          title="Mật khẩu và bảo mật"
          subtitle="Đổi mật khẩu đăng nhập"
          onClick={() => setActiveSheet("password")}
        />
        <SettingsRow
          icon={<ShieldCheck className="h-4 w-4" />}
          title="Thiết bị đăng nhập"
          subtitle={sessionCount !== null ? `${sessionCount} phiên đang hoạt động` : "Quản lý thiết bị đã đăng nhập"}
          onClick={() => setActiveSheet("sessions")}
        />
      </SettingsSection>

      <SettingsSection title="Hiển thị">
        <SettingsRow
          icon={
            mode === "light" ? (
              <Sun className="h-4 w-4" />
            ) : mode === "dark" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )
          }
          title="Giao diện"
          nowrapTitle
          trailing={
            <div
              role="radiogroup"
              aria-label="Chế độ hiển thị"
              className="inline-flex items-center rounded-full bg-bg-muted p-0.5 gap-0.5"
            >
              {THEME_MODES.map((opt) => {
                const active = mode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(opt.value)}
                    className={clsx(
                      "min-h-[44px] rounded-full px-3 sm:px-3.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap",
                      active ? "bg-surface text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          }
        />
      </SettingsSection>

      <SettingsSection>
        <SettingsRow
          danger
          disabled={signingOut}
          icon={<LogOut className="h-4 w-4" />}
          title="Đăng xuất"
          trailing={null}
          onClick={() => void handleLogout()}
        />
      </SettingsSection>

      <SettingsSheet
        open={activeSheet !== null}
        title={activeSheet ? SHEET_META[activeSheet].title : ""}
        onClose={() => setActiveSheet(null)}
      >
        {activeSheet === "profile" ? (
          <ProfileFormCard embedded onSaved={() => setActiveSheet(null)} />
        ) : activeSheet === "password" ? (
          <PasswordFormCard embedded onSaved={() => setActiveSheet(null)} />
        ) : activeSheet === "sessions" ? (
          <SessionsCard embedded onCountChange={setSessionCount} />
        ) : null}
      </SettingsSheet>
    </div>
  );
}

