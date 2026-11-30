"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { CalendarClock, HeartHandshake, Mic, Plus, Users } from "lucide-react";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { FamilyWsClient } from "@/lib/ws-client";
import { familyStore, useFamilyStore } from "@/store/family-store";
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

  const user = useFamilyStore((s) => s.user);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const setActiveHousehold = useFamilyStore((s) => s.setActiveHousehold);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const setWsState = useFamilyStore((s) => s.setWsState);
  const setBrowserOnline = useFamilyStore((s) => s.setBrowserOnline);
  const applyWsEvent = useFamilyStore((s) => s.applyWsEvent);

  useEffect(() => {
    let cancelled = false;
    const wsClient = new FamilyWsClient({
      wsBaseUrl,
      onMessage: (ev) => applyWsEvent(ev),
      onStateChange: (st) => setWsState(st),
    });

    setUnauthorizedHandler(() => {
      wsClient.stop();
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

    void bootstrap().then(() => {
      if (!cancelled && familyStore.getState().user !== null) {
        wsClient.start();
      }
    });

    return () => {
      cancelled = true;
      wsClient.stop();
      setUnauthorizedHandler(null);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [applyWsEvent, bootstrap, router, setBrowserOnline, setWsState, wsBaseUrl]);

  return (
    <div className="min-h-dvh flex flex-col bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-border lumo-nav-glass">
        <div className="mx-auto max-w-5xl px-4 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-subcard border border-border bg-surface p-1">
              <Image
                src="/brand/logo-luminostech.png"
                alt="Logo Luminos Tech"
                width={28}
                height={28}
                className="h-7 w-7 object-contain"
                priority
              />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="text-sm sm:text-[15px] font-bold text-ink truncate">LUMO Gia Đình</p>
              <p className="text-[11px] text-ink-muted truncate">An tâm mỗi ngày</p>
            </div>
          </div>

          <nav
            aria-label="Điều hướng gia đình"
            className="hidden md:flex items-center gap-1"
          >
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
                      "lumo-pressable min-h-[40px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap shadow-lumo-card",
                      active
                        ? "bg-accent-hover text-surface ring-2 ring-accent/30"
                        : "bg-accent text-surface hover:bg-accent-hover"
                    )}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 stroke-[2.5]" />
                    <span>{tab.label}</span>
                  </Link>
                );
              }
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={clsx(
                    "lumo-pressable min-h-[40px] inline-flex items-center gap-1.5 rounded-btn px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap",
                    active
                      ? "bg-accent-soft text-accent"
                      : "text-ink-secondary hover:bg-bg-muted hover:text-ink"
                  )}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {households.length > 1 ? (
              <div>
                <label htmlFor="household-switcher" className="sr-only">
                  Chọn ngôi nhà
                </label>
                <select
                  id="household-switcher"
                  value={activeHouseholdId ?? ""}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (Number.isFinite(id) && id > 0) void setActiveHousehold(id);
                  }}
                  className="min-h-[40px] rounded-btn border border-border bg-surface px-2.5 py-1.5 text-[13px] font-semibold text-ink max-w-[130px] sm:max-w-[165px]"
                >
                  {households.map((hh) => (
                    <option key={hh.id ?? hh.name} value={hh.id ?? ""}>
                      {hh.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <Link
              href="/tai-khoan"
              aria-label="Quản lý tài khoản cá nhân"
              className={clsx(
                "lumo-pressable min-h-[42px] md:min-h-[40px] inline-flex items-center gap-2 rounded-full border pl-1 pr-1 sm:pr-3 py-1 transition-colors",
                pathname === "/tai-khoan"
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border bg-surface text-ink hover:bg-bg-muted"
              )}
            >
              <UserAvatar
                fullName={user?.full_name}
                size="sm"
                active={pathname === "/tai-khoan"}
              />
              <span className="hidden sm:inline text-[13px] font-semibold max-w-[115px] truncate">
                {user?.full_name?.trim().split(/\s+/).slice(-1)[0] || "Tài khoản"}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 min-w-0 mx-auto w-full max-w-5xl px-4 pt-4 sm:pt-5 pb-24 md:pb-12 space-y-4">
        <OfflineDegradedBanner />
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
                        ? "bg-accent-hover text-surface"
                        : "bg-accent text-surface hover:bg-accent-hover"
                    )}
                  >
                    <Icon aria-hidden="true" className="h-5 w-5 stroke-[2.5]" />
                  </span>
                  <span
                    className={clsx(
                      "mt-0.5 truncate max-w-full",
                      active ? "text-accent font-bold" : "text-ink"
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
                  active ? "text-accent" : "text-ink-muted hover:text-ink"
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
