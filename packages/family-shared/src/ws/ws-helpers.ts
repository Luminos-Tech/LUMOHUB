import type {
  NetworkStateAdapter,
  RealtimeTicketProvider,
  WebSocketFactory,
} from "../adapters.ts";
import type { WsFamilyServerMessage } from "../types/ws.ts";

export type WsConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline";

export interface FamilyWsClientOptions {
  wsBaseUrl: string;
  ticketProvider: RealtimeTicketProvider;
  onMessage: (event: WsFamilyServerMessage) => void;
  onAuthFailure?: () => void;
  onStateChange: (state: WsConnectionState) => void;
  networkAdapter?: NetworkStateAdapter;
  webSocketFactory?: WebSocketFactory;
  authTimeoutMs?: number;
  pingIntervalMs?: number;
  staleTimeoutMs?: number;
}

export const WS_READY_STATE_OPEN = 1;
export const DEFAULT_AUTH_TIMEOUT_MS = 9000;
export const DEFAULT_PING_INTERVAL_MS = 25000;
export const DEFAULT_STALE_TIMEOUT_MS = 55000;
export const BACKOFF_STEPS_MS = [1000, 2000, 4000, 8000, 16000, 30000] as const;

export function computeReconnectDelayMs(
  attempt: number,
  randomFn: () => number = Math.random
): number {
  const safeAttempt = Math.max(0, attempt);
  const idx = Math.min(safeAttempt, BACKOFF_STEPS_MS.length - 1);
  const baseDelay = BACKOFF_STEPS_MS[idx] ?? 30000;
  const jitter = Math.floor(Math.max(0, Math.min(0.9999, randomFn())) * 600);
  return baseDelay + jitter;
}
