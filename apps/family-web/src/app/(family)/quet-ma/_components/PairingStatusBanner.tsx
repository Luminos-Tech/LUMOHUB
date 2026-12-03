"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Cpu, QrCode, Users, Watch } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface PairingStatusBannerProps {
  hasHub: boolean;
  hubOnline: boolean;
  bandsCount: number;
}

const STEPS = [
  { num: "1", label: "Quét mã QR", icon: QrCode },
  { num: "2", label: "Xác nhận", icon: CheckCircle2 },
  { num: "3", label: "Gán Ba / Mẹ", icon: Users },
] as const;

export function PairingStatusBanner({
  hasHub,
  hubOnline,
  bandsCount,
}: PairingStatusBannerProps) {
  return (
    <section className="py-1 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">
            Ghép nối LUMO Hub &amp; Band
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Quét tem QR dưới đáy Hub hoặc mặt sau hộp Band.
          </p>
        </div>
        <Link
          href="/binh-an"
          className="lumo-pressable min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-warm-pop px-3.5 text-xs sm:text-sm font-bold text-warm-pop-ink hover:opacity-95 whitespace-nowrap shrink-0"
        >
          <span>Về Bình An</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-border">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
            <Cpu aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
            <span>LUMO Hub</span>
            <StatusBadge
              tone={!hasHub ? "offline" : hubOnline ? "safe" : "offline"}
              label={!hasHub ? "Chưa ghép" : hubOnline ? "Trực tuyến" : "Ngoại tuyến"}
            />
          </span>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink tabular-nums">
            <Watch aria-hidden="true" className="h-3.5 w-3.5 text-power-ink" />
            <span>LUMO Band: {bandsCount}/2</span>
          </span>
        </div>

        <ol className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
          {STEPS.map((st) => {
            const Icon = st.icon;
            return (
              <li key={st.num} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold text-accent-ink tabular-nums">
                  {st.num}
                </span>
                <Icon aria-hidden="true" className="h-3.5 w-3.5 text-ink-secondary hidden sm:inline" />
                <span className="font-semibold text-ink">{st.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
