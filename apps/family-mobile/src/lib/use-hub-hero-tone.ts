import { resolveHubHeroTone, type HubHeroTone } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import { useFamilyStore } from "@/store/family-store";

export type { HubHeroTone };

export function useHubHeroTone(): HubHeroTone {
  const overview = useFamilyStore((s) => s.overview);
  const nowMs = useNowTick();
  return resolveHubHeroTone(overview, nowMs);
}
