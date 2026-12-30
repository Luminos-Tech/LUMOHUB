"use client";

import React, { useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { hapticFeedback } from "@/lib/haptics";

const PULL_TRIGGER_PX = 56;
const PULL_MAX_PX = 76;

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}

export function PullToRefresh({ onRefresh, scrollContainerRef, children }: PullToRefreshProps) {
  const startYRef = useRef<number | null>(null);
  const thresholdReachedRef = useRef(false);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const getScrollTop = () => scrollContainerRef?.current?.scrollTop ?? window.scrollY;

  const canPull = () =>
    typeof window !== "undefined" &&
    getScrollTop() <= 1 &&
    !refreshing &&
    !document.querySelector('[role="dialog"], [role="alertdialog"]');

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || !canPull()) {
      startYRef.current = null;
      return;
    }
    thresholdReachedRef.current = false;
    startYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || e.touches.length !== 1) return;
    if (getScrollTop() > 1) {
      startYRef.current = null;
      thresholdReachedRef.current = false;
      if (pullPx !== 0) setPullPx(0);
      return;
    }
    const dy = (e.touches[0]?.clientY ?? startYRef.current) - startYRef.current;
    if (dy <= 6) {
      if (pullPx !== 0) setPullPx(0);
      return;
    }
    const damped = Math.min(PULL_MAX_PX, Math.round((dy - 6) * 0.45));
    if (damped >= PULL_TRIGGER_PX && !thresholdReachedRef.current) {
      thresholdReachedRef.current = true;
      hapticFeedback.light();
    } else if (damped < PULL_TRIGGER_PX && thresholdReachedRef.current) {
      thresholdReachedRef.current = false;
    }
    setPullPx(damped);
  };

  const handleTouchEnd = () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    thresholdReachedRef.current = false;
    if (pullPx >= PULL_TRIGGER_PX && !refreshing) {
      setRefreshing(true);
      setPullPx(44);
      void onRefresh().finally(() => {
        hapticFeedback.success();
        setRefreshing(false);
        setPullPx(0);
      });
      return;
    }
    setPullPx(0);
  };

  const activeOffset = refreshing ? 44 : pullPx;
  const visible = refreshing || pullPx > 8;
  const progressRatio = Math.min(1, pullPx / PULL_TRIGGER_PX);

  return (
    <div
      className="relative flex-1 flex flex-col overscroll-y-contain"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        startYRef.current = null;
        thresholdReachedRef.current = false;
        if (!refreshing) setPullPx(0);
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-2 inset-x-0 z-20 flex justify-center transition-opacity duration-150"
        style={{
          opacity: visible ? 1 : 0,
          transform: `translate3d(0, ${Math.max(0, Math.round(activeOffset * 0.25))}px, 0) scale(${visible ? 1 : 0.8})`,
        }}
      >
        <span className="h-9 w-9 rounded-full lumo-liquid-glass flex items-center justify-center">
          <RefreshCw
            className={`h-4 w-4 text-accent-ink ${refreshing ? "animate-spin" : ""}`}
            style={
              refreshing
                ? undefined
                : { transform: `rotate(${Math.round(progressRatio * 240)}deg)` }
            }
          />
        </span>
      </div>

      <div
        className={pullPx === 0 || refreshing ? "transition-transform duration-200 ease-out" : undefined}
        style={activeOffset > 0 ? { transform: `translate3d(0, ${activeOffset}px, 0)` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}
