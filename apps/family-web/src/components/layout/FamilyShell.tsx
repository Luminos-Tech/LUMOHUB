"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { CalendarClock, Cpu, HeartHandshake, Mic } from "lucide-react";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { FamilyWsClient } from "@/lib/ws-client";
import { familyStore, useFamilyStore } from "@/store/family-store";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { EmergencyTakeoverModal } from "@/components/emergency/EmergencyTakeoverModal";
import { UserAvatar } from "@/components/ui/UserAvatar";

const FAMILY_TABS = [
  { href: "/binh-an", label: "Bình An", icon: HeartHandshake },
  { href: "/loi-nhan", label: "Lời nhắn", icon: Mic },
  { href: "/lich-nhac", label: "Lịch nhắc", icon: CalendarClock },
  { href: "/thiet-bi", label: "Thiết bị", icon: Cpu },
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
        <div className="mx-auto max-w-5xl px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-subcard bg-accent text-surface font-bold text-base">
              L
            </span>
            <div className="min-w-0">
              <p className="text-base font-bold text-ink truncate">LUMO Gia Đình</p>
              <p className="text-xs text-ink-muted truncate">An tâm mỗi ngày</p>
            </div>
          </div>

          <nav
            aria-label="Điều hướng gia đình"
            className="hidden md:flex items-center gap-1.5"
          >
            {FAMILY_TABS.map((tab) => {
              const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={clsx(
                    "lumo-pressable min-h-[44px] inline-flex items-center gap-2 rounded-btn px-3.5 py-2 text-sm font-semibold",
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
                  className="min-h-[44px] rounded-btn border border-border bg-surface px-3 py-1.5 text-sm font-semibold text-ink max-w-[140px] sm:max-w-[170px]"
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
                "lumo-pressable min-h-[44px] inline-flex items-center gap-2 rounded-full border pl-1.5 pr-1.5 sm:pr-3 py-1 transition-colors",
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
              <span className="hidden sm:inline text-sm font-semibold max-w-[120px] truncate">
                {user?.full_name?.trim().split(/\s+/).slice(-1)[0] || "Tài khoản"}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 pt-5 pb-28 md:pb-12 space-y-5">
        <OfflineDegradedBanner />
        {children}
      </main>

      <nav
        aria-label="Thanh điều hướng 4 mục gia đình"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border lumo-nav-glass pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-[68px] max-w-lg mx-auto">
          {FAMILY_TABS.map((tab) => {
            const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={clsx(
                  "lumo-pressable min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 text-xs font-semibold",
                  active ? "text-accent" : "text-ink-muted hover:text-ink"
                )}
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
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
