import type {
  NetworkStateAdapter,
  RealtimeTicketProvider,
  WebSocketFactory,
  WebSocketLike,
} from "../adapters.ts";
import { parseWsFamilyServerMessage } from "../types/ws.ts";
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

const WS_READY_STATE_OPEN = 1;
const DEFAULT_AUTH_TIMEOUT_MS = 9000;
const DEFAULT_PING_INTERVAL_MS = 25000;
const DEFAULT_STALE_TIMEOUT_MS = 55000;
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

export class FamilyWsClient {
  private readonly options: FamilyWsClientOptions;
  private socket: WebSocketLike | null = null;
  private closedByUser = false;
  private retriedAuthTicket = false;
  private connectGen = 0;
  private retryAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private authTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastActivityMs = Date.now();
  private unsubscribeNetwork: (() => void) | null = null;

  constructor(options: FamilyWsClientOptions) {
    this.options = options;
  }

  private isNetworkOnline(): boolean {
    if (this.options.networkAdapter) {
      return this.options.networkAdapter.isOnline();
    }
    if (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean") {
      return navigator.onLine;
    }
    return true;
  }

  start(): void {
    this.closedByUser = false;
    this.retriedAuthTicket = false;
    this.unsubscribeNetwork?.();
    this.unsubscribeNetwork = null;

    if (this.options.networkAdapter) {
      this.unsubscribeNetwork = this.options.networkAdapter.subscribe((online) => {
        if (this.closedByUser) return;
        if (online) {
          this.retryAttempt = 0;
          void this.connect();
        } else {
          this.cleanupSocket();
          this.options.onStateChange("offline");
        }
      });
    } else if (typeof window !== "undefined") {
      const onOnline = () => {
        if (this.closedByUser) return;
        this.retryAttempt = 0;
        void this.connect();
      };
      const onOffline = () => {
        if (this.closedByUser) return;
        this.cleanupSocket();
        this.options.onStateChange("offline");
      };
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
      this.unsubscribeNetwork = () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }

    if (!this.isNetworkOnline()) {
      this.options.onStateChange("offline");
      return;
    }
    void this.connect();
  }

  stop(): void {
    this.closedByUser = true;
    this.clearTimers();
    this.cleanupSocket();
    this.unsubscribeNetwork?.();
    this.unsubscribeNetwork = null;
  }

  reconnectNow(): void {
    if (this.closedByUser || !this.isNetworkOnline()) {
      if (!this.isNetworkOnline()) this.options.onStateChange("offline");
      return;
    }
    this.retryAttempt = 0;
    this.retriedAuthTicket = false;
    this.clearTimers();
    this.cleanupSocket();
    void this.connect();
  }

  private clearTimers(): void {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.authTimer) { clearTimeout(this.authTimer); this.authTimer = null; }
    if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
  }

  private cleanupSocket(): void {
    this.clearTimers();
    if (!this.socket) return;
    try {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.close();
    } catch {
      // Ignore close errors
    }
    this.socket = null;
  }

  private scheduleReconnect(): void {
    if (this.closedByUser) return;
    if (!this.isNetworkOnline()) {
      this.options.onStateChange("offline");
      return;
    }
    this.options.onStateChange("reconnecting");
    const delayMs = computeReconnectDelayMs(this.retryAttempt);
    this.retryAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      void this.connect();
    }, delayMs);
  }

  private safeSend(ws: WebSocketLike, payload: string): boolean {
    try {
      ws.send(payload);
      return true;
    } catch {
      if (this.socket === ws) {
        this.cleanupSocket();
        this.scheduleReconnect();
      }
      return false;
    }
  }

  private createWebSocket(url: string): WebSocketLike {
    if (this.options.webSocketFactory) {
      return this.options.webSocketFactory(url);
    }
    return new WebSocket(url) as unknown as WebSocketLike;
  }

  private failAuthentication(): void {
    this.stop();
    this.options.onStateChange("offline");
    this.options.onAuthFailure?.();
  }

  private async connect(): Promise<void> {
    if (this.closedByUser) return;
    const gen = ++this.connectGen;
    this.cleanupSocket();
    this.options.onStateChange(
      this.retryAttempt === 0 ? "connecting" : "reconnecting"
    );

    let ticket = "";
    try {
      const res = await this.options.ticketProvider.getWsTicket();
      ticket = res.ticket;
    } catch (error) {
      if (this.closedByUser || gen !== this.connectGen) return;
      const status = error && typeof error === "object" && "status" in error ? error.status : null;
      if (status === 401 || status === 403) this.failAuthentication();
      else this.scheduleReconnect();
      return;
    }
    if (this.closedByUser || gen !== this.connectGen) return;

    const cleanBase = this.options.wsBaseUrl.replace(/\/+$/, "");
    // Never pass ws_ticket or JWT in the WebSocket URL query string.
    let ws: WebSocketLike;
    try {
      ws = this.createWebSocket(`${cleanBase}/ws/family`);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = ws;
    let isReady = false;
    const authTimeoutMs = this.options.authTimeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
    const pingIntervalMs = this.options.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
    const staleTimeoutMs = this.options.staleTimeoutMs ?? DEFAULT_STALE_TIMEOUT_MS;

    ws.onopen = () => {
      if (this.closedByUser || this.socket !== ws) return;
      this.lastActivityMs = Date.now();
      this.safeSend(ws, JSON.stringify({ type: "auth", ticket }));
    };
    this.authTimer = setTimeout(() => {
      if (!isReady && this.socket === ws) {
        this.cleanupSocket();
        this.scheduleReconnect();
      }
    }, authTimeoutMs);

    ws.onmessage = (ev) => {
      this.lastActivityMs = Date.now();
      let raw: unknown;
      try {
        raw = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const parsed = parseWsFamilyServerMessage(raw);
      if (!parsed) return;

      if (parsed.type === "ready") {
        isReady = true;
        this.retryAttempt = 0;
        this.retriedAuthTicket = false;
        if (this.authTimer) {
          clearTimeout(this.authTimer);
          this.authTimer = null;
        }
        this.options.onStateChange("connected");
        if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.pingTimer = setInterval(() => {
          if (this.socket !== ws || ws.readyState !== WS_READY_STATE_OPEN) return;
          if (Date.now() - this.lastActivityMs > staleTimeoutMs) {
            ws.close();
            return;
          }
          this.safeSend(ws, JSON.stringify({ type: "ping" }));
        }, pingIntervalMs);
        return;
      }

      if (parsed.type === "ping") {
        if (ws.readyState === WS_READY_STATE_OPEN) {
          this.safeSend(ws, JSON.stringify({ type: "pong" }));
        }
        return;
      }

      if (parsed.type === "pong") {
        return;
      }

      this.options.onMessage(parsed);
    };

    ws.onclose = (event) => {
      if (this.socket !== ws) return;
      const closeCode = event && typeof event === "object" && "code" in event ? Number(event.code) : undefined;
      if (closeCode === 4401 || (closeCode === 1008 && !isReady)) {
        if (!this.retriedAuthTicket) {
          this.retriedAuthTicket = true;
          this.cleanupSocket();
          this.scheduleReconnect();
          return;
        }
        this.failAuthentication();
        return;
      }
      if (closeCode === 1008) {
        this.failAuthentication();
        return;
      }
      this.cleanupSocket();
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose handles cleanup and backoff reconnect
    };
  }
}
