"use client";

import React from "react";
import Link from "next/link";
import { Phone } from "lucide-react";
import { sanitizeTelHref, type ElderRead, type VoiceRead } from "@lumohub/family-shared";
import { formatDurationSec } from "@/lib/format";

interface VoiceStudioHeroProps {
  voices: VoiceRead[];
  callableElder?: ElderRead;
}

export function VoiceStudioHero({
  voices,
  callableElder,
}: VoiceStudioHeroProps) {
  const count = voices.length;
  const totalMs = voices.reduce((acc, v) => acc + v.duration_ms, 0);
  const callHref = callableElder?.phone?.trim() ? sanitizeTelHref(callableElder.phone.trim()) : null;
  const callLabel = callableElder ? `Gọi ${callableElder.display_name}` : "Gọi Ba Mẹ";
  const summaryText =
    count > 0
      ? `${count}/4 bản thu · Tổng ${formatDurationSec(totalMs)}`
      : "0/4 bản thu · Tối đa 30 giây";

  const callBtnCls =
    "lumo-pressable min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-full bg-bg-muted px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-ink hover:bg-accent-soft whitespace-nowrap shrink-0";

  return (
    <section className="py-1 flex items-center justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug">Lời nhắn</h1>
        <p className="text-xs sm:text-sm text-ink-secondary tabular-nums">{summaryText}</p>
      </div>

      {callHref ? (
        <a href={callHref} className={callBtnCls}>
          <Phone aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0" />
          <span>{callLabel}</span>
        </a>
      ) : (
        <Link href="/gia-dinh" className={callBtnCls}>
          <Phone aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0" />
          <span>{callLabel}</span>
        </Link>
      )}
    </section>
  );
}

