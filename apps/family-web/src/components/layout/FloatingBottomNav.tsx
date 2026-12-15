"use client";

import React from "react";
import Link from "next/link";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";

export interface FamilyTabItem {
  readonly href: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly isCenterAction: boolean;
}

interface FloatingBottomNavProps {
  tabs: readonly FamilyTabItem[];
  pathname: string;
}

export function FloatingBottomNav({ tabs, pathname }: FloatingBottomNavProps) {
  return (
    <nav
      aria-label="Thanh điều hướng 5 mục gia đình"
      className="md:hidden fixed bottom-3 inset-x-3 z-30 mx-auto max-w-md mb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-[62px] items-center rounded-full bg-nav-dock px-2 border border-hero-track shadow-xl">
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const Icon = tab.icon;
          if (tab.isCenterAction) {
            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch
                aria-label="Quét mã ghép nối thiết bị"
                className="lumo-pressable min-h-[44px] flex flex-col items-center justify-center"
              >
                <span
                  className={clsx(
                    "h-11 w-11 rounded-full flex items-center justify-center transition-colors shadow-lumo-card",
                    active
                      ? "bg-warm-pop text-warm-pop-ink"
                      : "bg-accent text-on-accent hover:bg-accent-hover"
                  )}
                >
                  <Icon aria-hidden="true" className="h-5 w-5 stroke-[2.5]" />
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={tab.href}
              href={tab.href}
              prefetch
              className={clsx(
                "lumo-pressable min-h-[46px] rounded-full flex flex-col items-center justify-center gap-0.5 px-1 text-[10.5px] font-semibold leading-tight transition-colors",
                active ? "bg-nav-dock-active text-nav-dock-fg" : "text-nav-dock-muted hover:text-nav-dock-fg"
              )}
            >
              <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate max-w-full">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
