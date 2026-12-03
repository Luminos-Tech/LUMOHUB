"use client";

import React from "react";
import Link from "next/link";
import { MessageSquareHeart, Phone, QrCode, SlidersHorizontal, Users } from "lucide-react";
import { sanitizeTelHref, type ElderRead } from "@lumohub/family-shared";

interface HeroQuickDockProps {
  hasHub: boolean;
  hubStale: boolean;
  callableElder: ElderRead | undefined;
  neighborPhone: string | undefined;
  neighborName: string;
  onSpeakClick: () => void;
  onOpenHubSheet: () => void;
}

export function HeroQuickDock({
  hasHub,
  hubStale,
  callableElder,
  neighborPhone,
  neighborName,
  onSpeakClick,
  onOpenHubSheet,
}: HeroQuickDockProps) {
  const callHref = callableElder?.phone?.trim()
    ? sanitizeTelHref(callableElder.phone.trim())
    : hubStale && neighborPhone
      ? sanitizeTelHref(neighborPhone)
      : null;
  const callLabel = callableElder
    ? `Gọi ${callableElder.display_name}`
    : hubStale && neighborPhone
      ? `Nhờ ${neighborName}`
      : "Ba Mẹ";

  return (
    <div className="rounded-[20px] bg-hero-tray p-1.5 grid grid-cols-3 gap-1.5">
      {hasHub ? (
        <button
          type="button"
          onClick={onSpeakClick}
          className="lumo-pressable min-h-[44px] rounded-[14px] bg-warm-pop px-2 py-2 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold text-warm-pop-ink hover:opacity-95 whitespace-nowrap min-w-0"
        >
          <MessageSquareHeart aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="truncate">Nói qua Hub</span>
        </button>
      ) : (
        <Link
          href="/quet-ma"
          className="lumo-pressable min-h-[44px] rounded-[14px] bg-warm-pop px-2 py-2 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold text-warm-pop-ink hover:opacity-95 whitespace-nowrap min-w-0"
        >
          <QrCode aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="truncate">Ghép Hub</span>
        </Link>
      )}

      {callHref ? (
        <a
          href={callHref}
          className="lumo-pressable min-h-[44px] rounded-[14px] bg-hero-surface/65 px-2 py-2 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-hero-text hover:bg-hero-surface/85 whitespace-nowrap min-w-0"
        >
          <Phone aria-hidden="true" className="h-3.5 w-3.5 text-hero-safe shrink-0" />
          <span className="truncate">{callLabel}</span>
        </a>
      ) : (
        <Link
          href="/gia-dinh"
          className="lumo-pressable min-h-[44px] rounded-[14px] bg-hero-surface/65 px-2 py-2 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-hero-text hover:bg-hero-surface/85 whitespace-nowrap min-w-0"
        >
          <Users aria-hidden="true" className="h-3.5 w-3.5 text-hero-accent shrink-0" />
          <span className="truncate">Ba Mẹ</span>
        </Link>
      )}

      <button
        type="button"
        onClick={onOpenHubSheet}
        className="lumo-pressable min-h-[44px] rounded-[14px] bg-hero-surface/65 px-2 py-2 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-hero-text hover:bg-hero-surface/85 whitespace-nowrap min-w-0"
      >
        <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5 text-hero-power shrink-0" />
        <span className="truncate">{hasHub ? "Cài Hub" : "Nhập mã"}</span>
      </button>
    </div>
  );
}
