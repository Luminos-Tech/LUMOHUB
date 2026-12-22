import { isHubHeartbeatStale } from "../schemas/device.ts";
import type { OverviewResponse } from "../schemas/household.ts";

export type HubHeroTone = "safe" | "warn" | "danger" | "offline";

export function resolveHubHeroTone(
  overview: OverviewResponse | null | undefined,
  nowMs: number = Date.now()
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
