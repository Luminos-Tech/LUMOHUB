"use client";

import { useNowTick } from "@/lib/use-now-tick";
import React, { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { CalendarClock, HeartHandshake, Mic, Moon, Plus, Sun, Users } from "lucide-react";
import { motion } from "motion/react";
import { isHubHeartbeatStale } from "@lumohub/family-shared";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { FamilyWsClient } from "@/lib/ws-client";
import { familyStore, useFamilyStore } from "@/store/family-store";
import { useTheme } from "@/components/theme/ThemeProvider";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { EmergencyTakeoverModal } from "@/components/emergency/EmergencyTakeoverModal";
import { UserAvatar } from "@/components/ui/UserAvatar";

const FAMILY_TABS = [
  { href: "/binh-an", label: "Bình An", icon: HeartHandshake, isCenterAction: false },
  { href: "/loi-nhan", label: "Lời nhắn", icon: Mic, isCenterAction: false },
  { href: "/quet-ma", label: "Quét mã", icon: Plus, isCenterAction: true },
  { href: "/lich-nhac", label: "Lịch nhắc", icon: CalendarClock, isCenterAction: false },
  { href: "/gia-dinh", label: "Gia đình", icon: Users, isCenterAction: false },
] as const;

export function FamilyShell({
  children,
  wsBaseUrl,
}: {
  children: React.ReactNode;
  wsBaseUrl?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolved, toggleTheme } = useTheme();
  const nowMs = useNowTick();

  const user = useFamilyStore((s) => s.user);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const setActiveHousehold = useFamilyStore((s) => s.setActiveHousehold);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const setWsState = useFamilyStore((s) => s.setWsState);
  const setBrowserOnline = useFamilyStore((s) => s.setBrowserOnline);
  const applyWsEvent = useFamilyStore((s) => s.applyWsEvent);


  const hasUser = user !== null;
  const hhKey = households.map((h) => h.id ?? 0).sort((a, b) => a - b).join(",");

  useEffect(() => {
    setUnauthorizedHandler(() => {
      familyStore.getState().reset();
      router.replace("/dang-nhap");
    });
    if (typeof navigator !== "undefined") {
      setBrowserOnline(navigator.onLine);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => {});
      }
    }
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    void bootstrap();
    return () => {
      setUnauthorizedHandler(null);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [bootstrap, router, setBrowserOnline]);

  useEffect(() => {
    if (!hasUser) return;
    const wsClient = new FamilyWsClient({
      wsBaseUrl,
      onMessage: (ev) => applyWsEvent(ev),
      onStateChange: (st) => setWsState(st),
      onAuthFailure: () => {
        familyStore.getState().reset();
        router.replace("/dang-nhap");
      },
    });
    wsClient.start();
    return () => wsClient.stop();
  }, [hasUser, hhKey, wsBaseUrl, applyWsEvent, setWsState, router]);

  const hub = overview?.hub ?? null;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));

  return (
    <div className="min-h-dvh flex flex-col bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-border lumo-nav-glass">
        <div className="lumo-brand-bar w-full" aria-hidden="true" />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 sm:h-[60px] flex items-center justify-between gap-2.5">
          <Link href="/binh-an" className="flex items-center gap-2 shrink-0">
            <Image
              src="/brand/logo-luminostech.png"
              alt="Logo Luminos Tech"
              width={32}
              height={32}
              className="h-8 w-8 object-contain shrink-0"
              priority
            />
            <span className="text-[15px] font-bold tracking-tight text-ink whitespace-nowrap">
              LUMO<span className="hidden xl:inline"> Gia Đình</span>
            </span>
          </Link>

          <nav aria-label="Điều hướng gia đình" className="hidden md:flex items-center gap-0.5 lg:gap-1 shrink-0">
            {FAMILY_TABS.map((tab) => {
              const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              const Icon = tab.icon;
              if (tab.isCenterAction) {
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-label="Quét mã ghép nối thiết bị"
                    className={clsx(
                      "lumo-pressable min-h-[38px] inline-flex items-center gap-1.5 rounded-full px-3 lg:px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap shadow-lumo-card",
                      active
                        ? "bg-accent-hover text-on-accent ring-2 ring-accent/30"
                        : "bg-accent text-on-accent hover:bg-accent-hover"
                    )}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 stroke-[2.5] shrink-0" />
                    <span>{tab.label}</span>
                  </Link>
                );
              }
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={clsx(
                    "relative lumo-pressable min-h-[38px] inline-flex items-center gap-1.5 rounded-btn px-2.5 lg:px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors",
                    active ? "text-accent-ink" : "text-ink-secondary hover:bg-bg-muted/70 hover:text-ink"
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-btn bg-accent-soft -z-10"
                    />
                  ) : null}
                  <Icon aria-hidden="true" className="hidden lg:inline h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            {hub ? (
              <Link
                href="/binh-an"
                aria-label={hubOnline ? "LUMO Hub trực tuyến" : "LUMO Hub ngoại tuyến"}
                title={hubOnline ? "LUMO Hub trực tuyến" : "LUMO Hub ngoại tuyến"}
                className={clsx(
                  "lumo-pressable hidden md:inline-flex min-h-[34px] min-w-[34px] items-center justify-center gap-1.5 rounded-full px-2 lg:px-3 py-1 text-xs font-semibold hover:opacity-90 whitespace-nowrap",
                  hubOnline ? "bg-safe-soft text-safe-ink" : "bg-offline-badge-bg text-offline-badge-fg"
                )}
              >
                <span
                  aria-hidden="true"
                  className={clsx(
                    "h-2 w-2 rounded-full shrink-0",
                    hubOnline ? "bg-safe-ink ring-[3px] ring-safe/25" : "bg-offline-badge-dot"
                  )}
                />
                <span className="hidden lg:inline">{hubOnline ? "Trực tuyến" : "Ngoại tuyến"}</span>
              </Link>
            ) : null}

            {households.length > 1 ? (
              <div>
                <label htmlFor="household-switcher" className="sr-only">Chọn ngôi nhà</label>
                <select
                  id="household-switcher"
                  value={activeHouseholdId ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (Number.isFinite(id) && id > 0) void setActiveHousehold(id);
                  }}
                  className="min-h-[36px] rounded-btn border border-border bg-surface px-2 py-1 text-xs sm:text-[13px] font-semibold text-ink max-w-[112px] lg:max-w-[126px] xl:max-w-[144px]"
                >
                  {households.map((hh) => (
                    <option key={hh.id ?? hh.name} value={hh.id ?? ""}>{hh.name}</option>
                  ))}
                </select>
              </div>
            ) : null}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolved === "dark" ? "Chuyển sang giao diện sáng Luminos" : "Chuyển sang giao diện tối Sapphire"}
              title={resolved === "dark" ? "Giao diện sáng Luminos" : "Giao diện tối Sapphire"}
              className="lumo-pressable min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full bg-bg-muted text-ink-secondary hover:bg-accent-soft hover:text-ink"
            >
              {resolved === "dark" ? (
                <Sun aria-hidden="true" className="h-4 w-4 text-warn-ink" />
              ) : (
                <Moon aria-hidden="true" className="h-4 w-4 text-accent-ink" />
              )}
            </button>

            <Link
              href="/tai-khoan"
              aria-label="Quản lý tài khoản cá nhân"
              className={clsx(
                "lumo-pressable min-h-[38px] inline-flex items-center gap-2 rounded-full pl-1 pr-1 sm:pr-2.5 md:pr-1 xl:pr-3 py-0.5 transition-colors",
                pathname === "/tai-khoan"
                  ? "bg-accent-soft text-accent-ink"
                  : "bg-bg-muted text-ink hover:bg-accent-soft"
              )}
            >
              <UserAvatar fullName={user?.full_name} size="sm" active={pathname === "/tai-khoan"} />
              <span className="hidden sm:inline md:hidden xl:inline text-[13px] font-semibold max-w-[96px] truncate">
                {user?.full_name?.trim().split(/\s+/).slice(-1)[0] || "Tài khoản"}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 min-w-0 mx-auto w-full max-w-5xl px-4 pt-4 sm:pt-5 pb-24 md:pb-12 space-y-4">
        <OfflineDegradedBanner suppressHubOffline={pathname === "/binh-an"} />
        {children}
      </main>

      <nav
        aria-label="Thanh điều hướng 5 mục gia đình"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border lumo-nav-glass pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[64px] max-w-lg mx-auto">
          {FAMILY_TABS.map((tab) => {
            const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            const Icon = tab.icon;
            if (tab.isCenterAction) {
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-label="Quét mã ghép nối thiết bị"
                  className="lumo-pressable min-h-[44px] flex flex-col items-center justify-end pb-1.5 px-1 text-[11px] font-semibold leading-tight"
                >
                  <span
                    className={clsx(
                      "-mt-3.5 h-11 w-11 rounded-full flex items-center justify-center shadow-lumo-card ring-4 ring-bg transition-colors",
                      active
                        ? "bg-accent-hover text-on-accent"
                        : "bg-accent text-on-accent hover:bg-accent-hover"
                    )}
                  >
                    <Icon aria-hidden="true" className="h-5 w-5 stroke-[2.5]" />
                  </span>
                  <span
                    className={clsx(
                      "mt-0.5 truncate max-w-full",
                      active ? "text-accent-ink font-bold" : "text-ink"
                    )}
                  >
                    {tab.label}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={clsx(
                  "lumo-pressable min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold leading-tight",
                  active ? "text-accent-ink" : "text-ink-muted hover:text-ink"
                )}
              >
                <Icon aria-hidden="true" className="h-[19px] w-[19px]" />
                <span className="truncate max-w-full">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <EmergencyTakeoverModal />
    </div>
  );
}
