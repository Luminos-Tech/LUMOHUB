import {
  FamilyWsClient as SharedFamilyWsClient,
  type WsConnectionState,
  type WsFamilyServerMessage,
} from "@lumohub/family-shared";
import { apiClient } from "@/lib/api-client";
import { getWsBaseUrl } from "@/lib/env";
import { mobileNetworkAdapter } from "@/lib/network-adapter";

export type { WsConnectionState };

interface MobileWsCallbacks {
  wsBaseUrl?: string;
  onMessage: (event: WsFamilyServerMessage) => void;
  onAuthFailure?: () => void;
  onStateChange: (state: WsConnectionState) => void;
}

export class MobileFamilyWsClient extends SharedFamilyWsClient {
  constructor(callbacks: MobileWsCallbacks) {
    super({
      wsBaseUrl: (callbacks.wsBaseUrl ?? getWsBaseUrl()).replace(/\/+$/, ""),
      ticketProvider: apiClient,
      networkAdapter: mobileNetworkAdapter,
      onMessage: callbacks.onMessage,
      onStateChange: callbacks.onStateChange,
      onAuthFailure: callbacks.onAuthFailure,
    });
  }
}
