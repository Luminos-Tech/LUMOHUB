"use client";

import React from "react";
import { CheckCircle2, Cpu, QrCode, Users, Watch } from "lucide-react";

interface PairingStatusBannerProps {
  hasHub: boolean;
  bandsCount: number;
}

const STEPS = [
  { num: "1", label: "Quét mã QR", icon: QrCode },
  { num: "2", label: "Xác nhận", icon: CheckCircle2 },
  { num: "3", label: "Gán Ba / Mẹ", icon: Users },
] as const;

export function PairingStatusBanner({
  hasHub,
  bandsCount,
}: PairingStatusBannerProps) {
  return (
    <section className="py-1 space-y-3.5">
      <div className="space-y-1 min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">
          Ghép nối LUMO Hub &amp; Band
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary">
          Quét tem QR dưới đáy Hub hoặc mặt sau hộp Band.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-border">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-ink">
          <span className="inline-flex items-center gap-1.5">
            <Cpu aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
            <span>{hasHub ? "1 Hub" : "Chưa ghép Hub"}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Watch aria-hidden="true" className="h-3.5 w-3.5 text-power-ink" />
            <span>LUMO Band: {bandsCount}/2</span>
          </span>
        </div>

        <ol className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
          {STEPS.map((st) => {
            const Icon = st.icon;
            return (
              <li key={st.num} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-bold text-accent-ink tabular-nums">{st.num}.</span>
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

