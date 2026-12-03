"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Mic, Phone, Radio } from "lucide-react";
import clsx from "clsx";
import { sanitizeTelHref, type ElderRead, type VoiceRead } from "@lumohub/family-shared";
import { formatDurationSec } from "@/lib/format";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface VoiceStudioHeroProps {
  voices: VoiceRead[];
  hubOnline: boolean;
  hasHub: boolean;
  callableElder?: ElderRead;
  onQuickRecordNext: () => void;
}

const RADIUS = 32;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function VoiceStudioHero({
  voices,
  hubOnline,
  hasHub,
  callableElder,
  onQuickRecordNext,
}: VoiceStudioHeroProps) {
  const count = voices.length;
  const totalMs = voices.reduce((acc, v) => acc + v.duration_ms, 0);
  const syncedCount = voices.filter((v) => Boolean(v.synced_to_hub_at)).length;
  const progressPct = Math.min(100, (count / 4) * 100);
  const dashOffset = CIRCUMFERENCE * (1 - progressPct / 100);
  const callHref = callableElder?.phone?.trim() ? sanitizeTelHref(callableElder.phone.trim()) : null;
  const callLabel = callableElder ? `Gọi ${callableElder.display_name}` : "Gọi Ba Mẹ";

  const progressRing = (
    <div
      role="progressbar"
      aria-label={`Tiến độ 4 lời nhắn gia đình: ${count} trên 4`}
      aria-valuemin={0}
      aria-valuemax={4}
      aria-valuenow={count}
      className="relative h-[74px] w-[74px] sm:h-[78px] sm:w-[78px] flex items-center justify-center"
    >
      <svg viewBox="0 0 78 78" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="39" cy="39" r={RADIUS} fill="none" strokeWidth="7" className="stroke-hero-track" />
        <circle
          cx="39"
          cy="39"
          r={RADIUS}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          className={clsx(
            "lumo-dial-progress",
            count === 4 ? "stroke-hero-safe" : count > 0 ? "stroke-hero-accent" : "stroke-hero-subtext opacity-40"
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-base font-bold text-hero-text tabular-nums leading-none">{count}/4</span>
        <span className="text-[10px] font-semibold text-hero-subtext mt-0.5 leading-none">bản thu</span>
      </div>
    </div>
  );

  const heroClass = hubOnline
    ? "lumo-hero-dark lumo-hero-dark-safe"
    : hasHub
      ? "lumo-hero-dark lumo-hero-dark-offline"
      : "lumo-hero-dark";

  return (
    <section className={clsx("relative overflow-hidden p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4", heroClass)}>
      <HeroWaveBg />
      <div className="relative z-10 space-y-2.5 min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone={hubOnline ? "safe" : "offline"}
                label={
                  hubOnline
                    ? "Hub trực tuyến"
                    : hasHub
                      ? "Hub ngoại tuyến"
                      : "Chưa ghép Hub"
                }
              />
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-hero-subtext tabular-nums">
                <Radio aria-hidden="true" className="h-3.5 w-3.5 text-hero-accent" />
                <span>Tổng {formatDurationSec(totalMs)}</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-hero-text leading-snug text-balance">
              Lời nhắn gia đình
            </h1>
          </div>

          <div className="sm:hidden shrink-0">{progressRing}</div>
        </div>

        <p className="text-xs sm:text-sm text-hero-subtext leading-relaxed text-pretty">
          Mỗi mục tối đa 30s, phát trực tiếp về Hub.
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
          <TouchButton variant="warm" size="md" onClick={onQuickRecordNext}>
            {count < 4 ? (
              <>
                <Mic aria-hidden="true" className="h-4 w-4" />
                <span>{count === 0 ? "Thu lời nhắn" : "Thu tiếp"}</span>
              </>
            ) : (
              <>
                <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                <span>Nghe lại</span>
              </>
            )}
          </TouchButton>
          {callHref ? (
            <a
              href={callHref}
              className="lumo-pressable min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-hero-tray px-4 py-2 text-sm font-semibold text-hero-text hover:opacity-90 whitespace-nowrap"
            >
              <Phone aria-hidden="true" className="h-4 w-4 text-hero-safe shrink-0" />
              <span>{callLabel}</span>
            </a>
          ) : (
            <Link
              href="/gia-dinh"
              className="lumo-pressable min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-hero-tray px-4 py-2 text-sm font-semibold text-hero-text hover:opacity-90 whitespace-nowrap"
            >
              <Phone aria-hidden="true" className="h-4 w-4 text-hero-safe shrink-0" />
              <span>{callLabel}</span>
            </Link>
          )}
          {count > 0 ? (
            <span className="text-xs font-semibold text-hero-subtext tabular-nums">
              Đồng bộ {syncedCount}/{count}
            </span>
          ) : null}
        </div>
      </div>

      <div className="relative z-10 hidden sm:flex items-center justify-center px-3 shrink-0">
        {progressRing}
      </div>
    </section>
  );
}
