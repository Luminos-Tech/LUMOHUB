import { resolveHubHeroTone, type HubHeroTone } from "@lumohub/family-shared";
import { useNowTick } from "@/hooks/useNowTick";
import { useFamilyStore } from "@/stores/family-store";

export type { HubHeroTone };

export function useHubHeroTone(): HubHeroTone {
  const overview = useFamilyStore((s) => s.overview);
  const nowMs = useNowTick();
  return resolveHubHeroTone(overview, nowMs);
}
