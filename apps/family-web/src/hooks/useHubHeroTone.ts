"use client";

import { useNowTick } from "@/hooks/useNowTick";
import { useFamilyStore } from "@/stores/family-store";
import { resolveHubHeroTone, type HubHeroTone } from "@lumohub/family-shared";

export type { HubHeroTone };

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
