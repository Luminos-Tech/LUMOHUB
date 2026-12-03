"use client";

import React from "react";
import clsx from "clsx";
import { Activity, QrCode, Users, Watch } from "lucide-react";
import { isHubHeartbeatStale, type HubOverview } from "@lumohub/family-shared";
import { formatTimeHHMM } from "@/lib/format";
import { useNowTick } from "@/lib/use-now-tick";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface FamilyHeroSummaryProps {
  householdName: string;
  hub: HubOverview | null;
  bandsCount: number;
  eldersCount: number;
  timezone: string;
  onOpenInvite: () => void;
}

export function FamilyHeroSummary({
  householdName,
  hub,
  bandsCount,
  eldersCount,
  timezone,
  onOpenInvite,
}: FamilyHeroSummaryProps) {
  const nowMs = useNowTick();
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));
  const heroClass = !hub
    ? "lumo-hero-dark"
    : hubOnline
      ? "lumo-hero-dark lumo-hero-dark-safe"
      : "lumo-hero-dark lumo-hero-dark-offline";

  return (
    <section className={clsx("relative overflow-hidden p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4", heroClass)}>
      <HeroWaveBg />
      <div className="relative z-10 space-y-3 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-hero-text leading-snug text-balance">
            Gia đình · {householdName}
          </h1>
          <StatusBadge
            tone={hub ? (hubOnline ? "safe" : "offline") : "offline"}
            label={hub ? (hubOnline ? "Trực tuyến" : "Ngoại tuyến") : "Chưa có Hub"}
          />
        </div>

        <div className="border-t border-hero-track pt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-hero-subtext tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Users aria-hidden="true" className="h-3.5 w-3.5 text-hero-accent" />
            <span>
              Ba Mẹ: <strong className="font-semibold text-hero-text">{eldersCount}</strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Watch aria-hidden="true" className="h-3.5 w-3.5 text-hero-power" />
            <span>
              LUMO Band: <strong className="font-semibold text-hero-text">{bandsCount}/2</strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Activity aria-hidden="true" className="h-3.5 w-3.5 text-hero-safe" />
            <span>
              Tín hiệu Hub:{" "}
              <strong className="font-semibold text-hero-text">
                {hub ? formatTimeHHMM(hub.last_heartbeat_at, timezone) : "--:--"}
              </strong>
            </span>
          </span>
        </div>
      </div>

      <TouchButton variant="warm" size="md" className="relative z-10 w-full sm:w-auto shrink-0 whitespace-nowrap" onClick={onOpenInvite}>
        <QrCode aria-hidden="true" className="h-4 w-4" />
        <span>Mời người thân</span>
      </TouchButton>
    </section>
  );
}
