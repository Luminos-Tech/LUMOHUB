"use client";

import React from "react";
import clsx from "clsx";
import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { navigateFamily, useUiStore, type FamilyRoute } from "@/stores/ui-store";
import { FamilyLink } from "@/components/layout/FamilyLink";

export interface FamilyTabItem {
  readonly href: FamilyRoute;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly isCenterAction: boolean;
}

interface FloatingBottomNavProps {
  tabs: readonly FamilyTabItem[];
  activeRoute: FamilyRoute | null;
}

export function FloatingBottomNav({ tabs, activeRoute }: FloatingBottomNavProps) {
  const isNavCollapsed = useUiStore((s) => s.isNavCollapsed);

  return (
    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="md:hidden pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[calc(10px+env(safe-area-inset-bottom,0px))]"
    >
      <motion.nav
        aria-label="Thanh điều hướng 5 mục gia đình"
        animate={{
          maxWidth: isNavCollapsed ? 286 : 408,
          paddingLeft: isNavCollapsed ? 8 : 5,
          paddingRight: isNavCollapsed ? 8 : 5,
          paddingTop: 5,
          paddingBottom: 5,
        }}
        transition={{ type: "spring", stiffness: 400, damping: 36 }}
        className="pointer-events-auto lumo-liquid-glass grid w-full grid-cols-5 items-center rounded-full"
      >
        {tabs.map((tab) => {
          const active = activeRoute === tab.href;
          const Icon = tab.icon;

          if (tab.isCenterAction) {
            return (
              <div key={tab.href} className="flex items-center justify-center">
                <motion.button
                  type="button"
                  onClick={() => navigateFamily(tab.href)}
                  aria-label="Quét mã ghép nối thiết bị"
                  aria-current={active ? "page" : undefined}
                  whileTap={{ scale: 0.9 }}
                  animate={{
                    width: isNavCollapsed ? 42 : 48,
                    height: isNavCollapsed ? 32 : 36,
                  }}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className={clsx(
                    "flex items-center justify-center rounded-[14px] shadow-lumo-card transition-shadow",
                    active
                      ? "bg-warm-pop text-warm-pop-ink ring-2 ring-border-strong"
                      : "bg-accent text-on-accent"
                  )}
                >
                  <Icon
                    aria-hidden="true"
                    className={clsx(
                      "stroke-[2.5] transition-transform",
                      isNavCollapsed ? "h-[18px] w-[18px]" : "h-5 w-5"
                    )}
                  />
                </motion.button>
              </div>
            );
          }

          return (
            <FamilyLink
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "relative flex flex-col items-center justify-center rounded-full transition-transform active:scale-95",
                isNavCollapsed ? "h-9 px-1" : "h-12 px-1",
                active ? "text-nav-dock-fg" : "text-nav-dock-muted hover:text-nav-dock-fg"
              )}
            >
              {active ? (
                <motion.span
                  layoutId="lumo-floating-dock-pill"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-full bg-nav-dock-active"
                />
              ) : null}
              <Icon
                aria-hidden="true"
                className={clsx(
                  "relative z-10 shrink-0",
                  isNavCollapsed ? "h-5 w-5" : "h-[19px] w-[19px]"
                )}
              />
              <motion.span
                initial={false}
                animate={
                  isNavCollapsed
                    ? { opacity: 0, height: 0, marginTop: 0 }
                    : { opacity: 1, height: 12, marginTop: 2 }
                }
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                className="relative z-10 overflow-hidden whitespace-nowrap text-[10px] font-semibold leading-[12px] max-w-full"
              >
                {tab.label}
              </motion.span>
            </FamilyLink>
          );
        })}
      </motion.nav>
    </motion.div>
  );
}
