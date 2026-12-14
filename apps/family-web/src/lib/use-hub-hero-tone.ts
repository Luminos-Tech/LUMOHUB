"use client";

import { useNowTick } from "@/lib/use-now-tick";
import { useFamilyStore } from "@/store/family-store";
import { isHubHeartbeatStale, type OverviewResponse } from "@lumohub/family-shared";

export type HubHeroTone = "safe" | "warn" | "danger" | "offline";

const HERO_CLASS_MAP: Record<HubHeroTone, string> = {
  safe: "lumo-hero-dark-safe",
  warn: "lumo-hero-dark-warn",
  danger: "lumo-hero-dark-danger",
  offline: "lumo-hero-dark-offline",
};

const DOT_CLASS_MAP: Record<HubHeroTone, string> = {
  safe: "bg-hero-safe",
  warn: "bg-hero-warn",
  danger: "bg-hero-danger",
  offline: "bg-hero-subtext",
};

export function resolveHubHeroTone(
  overview: OverviewResponse | null | undefined,
  nowMs: number
): HubHeroTone {
  if (!overview) return "offline";
  if (overview.active_incident) {
    return overview.active_incident.status === "checking" ? "warn" : "danger";
  }
  const hub = overview.hub;
  if (!hub || !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs)) {
    return "offline";
  }
  return overview.today_checkin ? "safe" : "warn";
}

export function useHubHeroTone() {
  const overview = useFamilyStore((s) => s.overview);
  const nowMs = useNowTick();
  const tone = resolveHubHeroTone(overview, nowMs);
  return {
    tone,
    heroClass: HERO_CLASS_MAP[tone],
    statusDotClass: DOT_CLASS_MAP[tone],
  };
}
