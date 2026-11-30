import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import type { NetworkStateAdapter } from "@lumohub/family-shared";

function evaluateConnected(state: NetInfoState): boolean {
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

export function createMobileNetworkAdapter(): NetworkStateAdapter {
  let online = true;
  const listeners = new Set<(next: boolean) => void>();
  let netInfoUnsub: (() => void) | null = null;

  const ensureSubscription = () => {
    if (netInfoUnsub) return;
    netInfoUnsub = NetInfo.addEventListener((state) => {
      const nextOnline = evaluateConnected(state);
      if (nextOnline !== online) {
        online = nextOnline;
        listeners.forEach((cb) => cb(online));
      }
    });
  };

  return {
    isOnline: () => online,
    subscribe: (listener) => {
      listeners.add(listener);
      ensureSubscription();
      void NetInfo.fetch()
        .then((state) => {
          const nextOnline = evaluateConnected(state);
          if (nextOnline !== online) {
            online = nextOnline;
            listeners.forEach((cb) => cb(online));
          }
        })
        .catch(() => {});
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && netInfoUnsub) {
          netInfoUnsub();
          netInfoUnsub = null;
        }
      };
    },
  };
}

export const mobileNetworkAdapter = createMobileNetworkAdapter();
