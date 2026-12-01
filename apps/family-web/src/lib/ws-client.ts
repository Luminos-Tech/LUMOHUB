import {
  FamilyWsClient as SharedFamilyWsClient,
  type WsConnectionState,
  type WsFamilyServerMessage,
} from "@lumohub/family-shared";
import { apiClient } from "@/lib/api-client";

export type { WsConnectionState };

interface WsClientCallbacks {
  wsBaseUrl?: string;
  onMessage: (event: WsFamilyServerMessage) => void;
  onAuthFailure?: () => void;
  onStateChange: (state: WsConnectionState) => void;
}

function resolveWsBaseUrl(overrideUrl?: string): string {
  const configured = (overrideUrl || process.env.NEXT_PUBLIC_WS_URL || "").trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return window.location.protocol === "https:"
      ? `${proto}//${window.location.host}`
      : `${proto}//${window.location.hostname}:8000`;
  }
  return "ws://127.0.0.1:8000";
}

export class FamilyWsClient extends SharedFamilyWsClient {
  constructor(callbacks: WsClientCallbacks) {
    super({
      wsBaseUrl: resolveWsBaseUrl(callbacks.wsBaseUrl),
      ticketProvider: apiClient,
      onMessage: callbacks.onMessage,
      onAuthFailure: callbacks.onAuthFailure,
      onStateChange: callbacks.onStateChange,
    });
  }
}
