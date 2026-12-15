"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { CalendarClock, HeartHandshake, Mic, Plus, RefreshCw, Users } from "lucide-react";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { FamilyWsClient } from "@/lib/ws-client";
import { familyStore, useFamilyStore } from "@/store/family-store";
import { FloatingBottomNav } from "@/components/layout/FloatingBottomNav";
import { PullToRefresh } from "@/components/layout/PullToRefresh";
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
  const wsClientRef = useRef<FamilyWsClient | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const user = useFamilyStore((s) => s.user);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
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
    wsClientRef.current = wsClient;
    wsClient.start();
    return () => {
      if (wsClientRef.current === wsClient) wsClientRef.current = null;
      wsClient.stop();
    };
  }, [hasUser, hhKey, wsBaseUrl, applyWsEvent, setWsState, router]);

  const handleRefreshAll = useCallback(async () => {
    setManualRefreshing(true);
    try {
      wsClientRef.current?.reconnectNow();
      await bootstrap();
    } finally {
      setManualRefreshing(false);
    }
  }, [bootstrap]);

  return (
    <div className="relative z-10 min-h-dvh flex flex-col bg-transparent text-ink">
      <header className="sticky top-0 z-30 border-b border-border lumo-nav-glass">
        <div className="lumo-brand-bar w-full" aria-hidden="true" />
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 sm:h-[60px] flex items-center justify-between gap-2.5">
          <Link href="/binh-an" prefetch className="flex items-center gap-2 shrink-0">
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

          <nav aria-label="Điều hướng gia đình" className="hidden md:flex items-center gap-0.5 lg:gap-1 rounded-full bg-bg-muted/80 p-1 shrink-0">
            {FAMILY_TABS.map((tab) => {
              const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              const Icon = tab.icon;
              if (tab.isCenterAction) {
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    prefetch
                    aria-label="Quét mã ghép nối thiết bị"
                    className={clsx(
                      "lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-full px-3 lg:px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap shadow-lumo-card",
                      active
                        ? "bg-warm-pop text-warm-pop-ink"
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
                  prefetch
                  className={clsx(
                    "lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-full px-2.5 lg:px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors duration-100",
                    active
                      ? "bg-hero-surface text-hero-text"
                      : "text-ink-secondary hover:bg-surface/65 hover:text-ink"
                  )}
                >
                  <Icon aria-hidden="true" className="hidden lg:inline h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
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
              onClick={() => void handleRefreshAll()}
              disabled={manualRefreshing}
              aria-label="Làm mới dữ liệu"
              className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:bg-bg-muted hover:text-ink transition-colors disabled:opacity-60"
            >
              <RefreshCw aria-hidden="true" className={clsx("h-4 w-4", manualRefreshing && "animate-spin")} />
            </button>

            <Link
              href="/tai-khoan"
              prefetch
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

      <PullToRefresh onRefresh={handleRefreshAll}>
        <main className="flex-1 min-w-0 mx-auto w-full max-w-5xl px-4 pt-4 sm:pt-5 pb-28 md:pb-12 space-y-4">
          {children}
        </main>
      </PullToRefresh>

      <FloatingBottomNav tabs={FAMILY_TABS} pathname={pathname} />

      <EmergencyTakeoverModal />
    </div>
  );
}
