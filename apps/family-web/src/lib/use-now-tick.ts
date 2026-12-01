import { useSyncExternalStore } from "react";
import { getStalenessNow, subscribeStalenessClock } from "@lumohub/family-shared";

export function useNowTick(): number {
  return useSyncExternalStore(subscribeStalenessClock, getStalenessNow, () => 0);
}
