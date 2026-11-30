import type { WsTicketResponse } from "./schemas/auth.ts";

export type AuthMode = "cookie" | "bearer";

export interface TokenPair {
  accessToken: string;
  refreshToken: string | null;
}

export interface TokenStorageAdapter {
  getAccessToken: () => string | null | Promise<string | null>;
  getRefreshToken: () => string | null | Promise<string | null>;
  setTokens: (tokens: TokenPair) => void | Promise<void>;
  clearTokens: () => void | Promise<void>;
}

export function createCookieTokenAdapter(): TokenStorageAdapter {
  return {
    getAccessToken: () => null,
    getRefreshToken: () => null,
    setTokens: () => {},
    clearTokens: () => {},
  };
}

export function createMemoryTokenAdapter(
  initial?: Partial<TokenPair>
): TokenStorageAdapter {
  let accessToken: string | null = initial?.accessToken ?? null;
  let refreshToken: string | null = initial?.refreshToken ?? null;
  return {
    getAccessToken: () => accessToken,
    getRefreshToken: () => refreshToken,
    setTokens: (tokens) => {
      accessToken = tokens.accessToken;
      refreshToken = tokens.refreshToken;
    },
    clearTokens: () => {
      accessToken = null;
      refreshToken = null;
    },
  };
}

export type VoiceUploadFile =
  | Blob
  | {
      uri: string;
      name: string;
      type: string;
    };

export interface AudioRecordingResult {
  uri?: string;
  blob?: Blob;
  mimeType: string;
  durationMs: number;
  filename: string;
}

export interface AudioRecordOptions {
  maxDurationMs: number;
  sampleRateHz: 16000 | 24000;
}

export interface AudioAdapter {
  requestPermission: () => Promise<boolean>;
  startRecording: (options: AudioRecordOptions) => Promise<void>;
  stopRecording: () => Promise<AudioRecordingResult>;
  playStream: (url: string, headers?: Record<string, string>) => Promise<void>;
  stopPlayback: () => Promise<void>;
}

export interface RealtimeTicketProvider {
  getWsTicket: () => Promise<WsTicketResponse>;
}

export interface NetworkStateAdapter {
  isOnline: () => boolean;
  subscribe: (listener: (online: boolean) => void) => () => void;
}

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;
