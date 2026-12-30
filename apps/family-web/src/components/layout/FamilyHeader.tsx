"use client";

import React from "react";
import Image from "next/image";
import clsx from "clsx";
import { motion } from "motion/react";
import type { AuthMe, HouseholdRead } from "@lumohub/family-shared";
import type { FamilyRoute } from "@/stores/ui-store";
import { FamilyLink } from "@/components/layout/FamilyLink";
import type { FamilyTabItem } from "@/components/layout/FloatingBottomNav";
import { UserAvatar } from "@/components/ui/UserAvatar";

interface FamilyHeaderProps {
  tabs: readonly FamilyTabItem[];
  currentRoute: FamilyRoute | null;
  isScrolled: boolean;
  manualRefreshing: boolean;
  onRefresh: () => void;
  households: HouseholdRead[];
  activeHouseholdId: number | null;
  onSelectHousehold: (id: number) => void;
  user: AuthMe | null;
}

export function FamilyHeader({
  tabs,
  currentRoute,
  isScrolled,
  manualRefreshing,
  onRefresh,
  households,
  activeHouseholdId,
  onSelectHousehold,
  user,
}: FamilyHeaderProps) {
  return (
    <header
      className={clsx(
        "shrink-0 z-30 lumo-header-glass transition-colors duration-150",
        isScrolled ? "border-b border-border" : "border-b border-transparent"
      )}
    >
      <div className="lumo-brand-bar w-full" aria-hidden="true" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 sm:h-[60px] flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onRefresh}
          disabled={manualRefreshing}
          aria-label="Làm mới dữ liệu LUMO Gia Đình"
          title="Nhấn để làm mới"
          className="lumo-pressable flex items-center gap-2 shrink-0 disabled:opacity-75 text-left"
        >
          <Image
            src="/brand/logo-luminostech.png"
            alt="Logo Luminos Tech"
            width={32}
            height={32}
            className={clsx("h-8 w-8 object-contain shrink-0 transition-transform", manualRefreshing && "animate-spin")}
            priority
          />
          <span className="text-[15px] font-bold tracking-tight text-ink whitespace-nowrap">
            LUMO<span className="hidden xl:inline"> Gia Đình</span>
          </span>
        </button>

        <nav aria-label="Điều hướng gia đình" className="hidden md:flex items-center gap-0.5 lg:gap-1 rounded-full bg-bg-muted/80 p-1 shrink-0">
          {tabs.map((tab) => {
            const active = currentRoute === tab.href;
            const Icon = tab.icon;
            if (tab.isCenterAction) {
              return (
                <FamilyLink
                  key={tab.href}
                  href={tab.href}
                  aria-label="Quét mã ghép nối thiết bị"
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-full px-3 lg:px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap shadow-lumo-card",
                    active
                      ? "bg-warm-pop text-warm-pop-ink"
                      : "bg-accent text-on-accent hover:bg-accent-hover"
                  )}
                >
                  <Icon aria-hidden="true" className="h-4 w-4 stroke-[2.5] shrink-0" />
                  <span>{tab.label}</span>
                </FamilyLink>
              );
            }
            return (
              <FamilyLink
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "relative isolate min-h-[36px] inline-flex items-center gap-1.5 rounded-full px-2.5 lg:px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors active:scale-[0.97]",
                  active ? "text-hero-text" : "text-ink-secondary hover:text-ink"
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="lumo-desktop-nav-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-full bg-hero-surface -z-10"
                  />
                ) : null}
                <Icon aria-hidden="true" className="hidden lg:inline h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </FamilyLink>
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
                  if (Number.isFinite(id) && id > 0) onSelectHousehold(id);
                }}
                className="min-h-[36px] rounded-btn border border-border bg-surface px-2 py-1 text-xs sm:text-[13px] font-semibold text-ink max-w-[112px] lg:max-w-[126px] xl:max-w-[144px]"
              >
                {households.map((hh) => (
                  <option key={hh.id ?? hh.name} value={hh.id ?? ""}>{hh.name}</option>
                ))}
              </select>
            </div>
          ) : null}

          <FamilyLink
            href="/tai-khoan"
            aria-label="Quản lý tài khoản cá nhân"
            aria-current={currentRoute === "/tai-khoan" ? "page" : undefined}
            className={clsx(
              "lumo-pressable min-h-[38px] inline-flex items-center gap-2 rounded-full pl-1 pr-1 sm:pr-2.5 md:pr-1 xl:pr-3 py-0.5 transition-colors",
              currentRoute === "/tai-khoan"
                ? "bg-accent-soft text-accent-ink"
                : "bg-bg-muted text-ink hover:bg-accent-soft"
            )}
          >
            <UserAvatar fullName={user?.full_name} size="sm" active={currentRoute === "/tai-khoan"} />
            <span className="hidden sm:inline md:hidden xl:inline text-[13px] font-semibold max-w-[96px] truncate">
              {user?.full_name?.trim().split(/\s+/).slice(-1)[0] || "Tài khoản"}
            </span>
          </FamilyLink>
        </div>
      </div>
    </header>
  );
}
