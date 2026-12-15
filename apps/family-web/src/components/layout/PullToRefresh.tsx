"use client";

import React, { useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

const PULL_TRIGGER_PX = 56;
const PULL_MAX_PX = 76;

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
}

export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const startYRef = useRef<number | null>(null);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const canPull = () =>
    typeof window !== "undefined" &&
    window.scrollY <= 1 &&
    !refreshing &&
    !document.querySelector('[role="dialog"]');

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || !canPull()) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || e.touches.length !== 1) return;
    if (window.scrollY > 1) {
      startYRef.current = null;
      if (pullPx !== 0) setPullPx(0);
      return;
    }
    const dy = (e.touches[0]?.clientY ?? startYRef.current) - startYRef.current;
    if (dy <= 6) {
      if (pullPx !== 0) setPullPx(0);
      return;
    }
    const damped = Math.min(PULL_MAX_PX, Math.round((dy - 6) * 0.45));
    setPullPx(damped);
  };

  const handleTouchEnd = () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullPx >= PULL_TRIGGER_PX && !refreshing) {
      setRefreshing(true);
      setPullPx(44);
      void onRefresh().finally(() => {
        setRefreshing(false);
        setPullPx(0);
      });
      return;
    }
    setPullPx(0);
  };

  const indicatorHeight = refreshing ? 44 : pullPx;
  const visible = refreshing || pullPx > 8;

  return (
    <div
      className="flex-1 flex flex-col overscroll-y-contain"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        startYRef.current = null;
        if (!refreshing) setPullPx(0);
      }}
    >
      <div
        aria-hidden="true"
        className="flex items-center justify-center overflow-hidden transition-[height,opacity] duration-150 ease-out"
        style={{ height: indicatorHeight, opacity: visible ? 1 : 0 }}
      >
        <span className="h-9 w-9 rounded-full bg-surface border border-border shadow-lumo-card flex items-center justify-center">
          <RefreshCw
            className={`h-4 w-4 text-accent-ink ${refreshing ? "animate-spin" : ""}`}
            style={
              refreshing
                ? undefined
                : { transform: `rotate(${Math.min(270, pullPx * 4)}deg)` }
            }
          />
        </span>
      </div>
      {children}
    </div>
  );
}
