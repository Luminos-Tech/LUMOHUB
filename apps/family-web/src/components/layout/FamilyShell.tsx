"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { CalendarClock, HeartHandshake, Mic, Plus, Users } from "lucide-react";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { hapticFeedback } from "@/lib/haptics";
import { FamilyWsClient } from "@/lib/ws-client";
import { useFamilyStore } from "@/stores/family-store";
import { normalizeFamilyRoute, pushToast, useUiStore } from "@/stores/ui-store";
import { FamilyHeader } from "@/components/layout/FamilyHeader";
import { FamilyTabHost } from "@/components/layout/FamilyTabHost";
import { FloatingBottomNav } from "@/components/layout/FloatingBottomNav";
import { PullToRefresh } from "@/components/layout/PullToRefresh";
import { EmergencyTakeoverModal } from "@/components/emergency/EmergencyTakeoverModal";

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
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastScrollTopRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  const user = useFamilyStore((s) => s.user);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const setActiveHousehold = useFamilyStore((s) => s.setActiveHousehold);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const setWsState = useFamilyStore((s) => s.setWsState);
  const setOnline = useFamilyStore((s) => s.setOnline);
  const applyWsEvent = useFamilyStore((s) => s.applyWsEvent);
  const resetFamily = useFamilyStore((s) => s.reset);

  const storeRoute = useUiStore((s) => s.activeRoute);
  const openSheetCount = useUiStore((s) => s.openSheetCount);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const setNavCollapsed = useUiStore((s) => s.setNavCollapsed);

  const currentRoute = storeRoute ?? normalizeFamilyRoute(pathname);
  const hasUser = user !== null;
  const hhKey = households.map((h) => h.id ?? 0).sort((a, b) => a - b).join(",");
  const shouldScaleBack = isMobileViewport && openSheetCount > 0;

  useEffect(() => {
    setActiveRoute(normalizeFamilyRoute(pathname));
  }, [pathname, setActiveRoute]);

  useEffect(() => {
    const onPopState = () => {
      const next = normalizeFamilyRoute(window.location.pathname);
      if (next) setActiveRoute(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      setActiveRoute(null);
    };
  }, [setActiveRoute]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      resetFamily();
      router.replace("/dang-nhap");
    });
    if (typeof navigator !== "undefined") {
      setOnline(navigator.onLine);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => {});
      }
    }
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    void bootstrap();
    return () => {
      setUnauthorizedHandler(null);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [bootstrap, resetFamily, router, setOnline]);

  useEffect(() => {
    if (!hasUser) return;
    const wsClient = new FamilyWsClient({
      wsBaseUrl,
      onMessage: (ev) => applyWsEvent(ev),
      onStateChange: (st) => setWsState(st),
      onAuthFailure: () => {
        resetFamily();
        router.replace("/dang-nhap");
      },
    });
    wsClientRef.current = wsClient;
    wsClient.start();
    return () => {
      if (wsClientRef.current === wsClient) wsClientRef.current = null;
      wsClient.stop();
    };
  }, [hasUser, hhKey, wsBaseUrl, applyWsEvent, setWsState, resetFamily, router]);

  useEffect(() => {
    lastScrollTopRef.current = 0;
    setIsScrolled(false);
    setNavCollapsed(false);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [currentRoute, setNavCollapsed]);

  const handleScroll = useCallback(() => {
    if (!scrollRef.current || rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = scrollRef.current;
      if (!el) return;
      const st = el.scrollTop;
      const delta = st - lastScrollTopRef.current;
      setIsScrolled(st > 8);
      if (st <= 20) {
        setNavCollapsed(false);
        lastScrollTopRef.current = st;
        return;
      }
      if (delta > 10 && st > 44) {
        setNavCollapsed(true);
        lastScrollTopRef.current = st;
      } else if (delta < -10) {
        setNavCollapsed(false);
        lastScrollTopRef.current = st;
      }
    });
  }, [setNavCollapsed]);

  const handleRefreshAll = useCallback(async () => {
    hapticFeedback.light();
    setManualRefreshing(true);
    try {
      wsClientRef.current?.reconnectNow();
      await bootstrap();
      hapticFeedback.success();
      pushToast("Đã cập nhật dữ liệu mới nhất", "success");
    } finally {
      setManualRefreshing(false);
    }
  }, [bootstrap]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-bg text-ink">
      <motion.div
        animate={
          shouldScaleBack
            ? { scale: 0.965, borderRadius: 24, opacity: 0.9 }
            : { scale: 1, borderRadius: 0, opacity: 1 }
        }
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="relative flex h-full w-full flex-col overflow-hidden bg-bg"
      >
        <FamilyHeader
          tabs={FAMILY_TABS}
          currentRoute={currentRoute}
          isScrolled={isScrolled}
          manualRefreshing={manualRefreshing}
          onRefresh={() => void handleRefreshAll()}
          households={households}
          activeHouseholdId={activeHouseholdId}
          onSelectHousehold={(id) => void setActiveHousehold(id)}
          user={user}
        />

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="relative flex-1 overflow-y-auto lumo-scroll-area"
        >
          <PullToRefresh scrollContainerRef={scrollRef} onRefresh={handleRefreshAll}>
            <main className="mx-auto w-full max-w-5xl px-4 pt-4 sm:pt-5 pb-28 md:pb-12">
              {currentRoute ? <FamilyTabHost route={currentRoute} /> : children}
            </main>
          </PullToRefresh>
        </div>

        <div
          aria-hidden="true"
          className="md:hidden pointer-events-none absolute inset-x-0 bottom-0 z-20 h-20 lumo-scroll-edge-bottom"
        />

        <FloatingBottomNav tabs={FAMILY_TABS} activeRoute={currentRoute} />
      </motion.div>

      <EmergencyTakeoverModal />
    </div>
  );
}
