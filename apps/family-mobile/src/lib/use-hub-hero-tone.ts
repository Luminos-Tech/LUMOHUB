import { isHubHeartbeatStale, type OverviewResponse } from "@lumohub/family-shared";
import { useNowTick } from "@/lib/use-now-tick";
import { useFamilyStore } from "@/store/family-store";

export type HubHeroTone = "safe" | "warn" | "danger" | "offline";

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

export function useHubHeroTone(): HubHeroTone {
  const overview = useFamilyStore((s) => s.overview);
  const nowMs = useNowTick();
  return resolveHubHeroTone(overview, nowMs);
}
