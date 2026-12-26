import { create } from "zustand";
import { apiClient } from "@/lib/api-client";
import {
  registerMobilePushNotifications,
  unregisterMobilePushNotifications,
  type PushRegistrationStatus,
} from "@/lib/push-notifications";
import {
  clearStoredPushToken,
  getStoredPushOwner,
  getStoredPushToken,
  hasStoredSession,
  prepareSecureStorage,
  queuePushUnregister,
  secureStoreTokenAdapter,
} from "@/lib/secure-storage";
import { clearVoicePreviewCache } from "@/lib/voice-audio";
import { familyStore } from "@/stores/family-store";

export type AuthSessionStatus = "hydrating" | "authenticated" | "unauthenticated";

interface MobileSessionState {
  authStatus: AuthSessionStatus;
  pushStatus: PushRegistrationStatus;
  pushMessage: string | null;
  hydrateSession: () => Promise<void>;
  markAuthenticated: () => void;
  refreshPushRegistration: () => Promise<void>;
  signOut: () => Promise<void>;
  handleUnauthorized: () => Promise<void>;
  signingOut: boolean;
}

let activeSocketStop: (() => void) | null = null;
let activeSocketReconnect: (() => void) | null = null;

export function registerMobileSocketStop(stop: () => void): () => void {
  activeSocketStop = stop;
  return () => { if (activeSocketStop === stop) activeSocketStop = null; };
}

export function registerMobileSocketReconnect(reconnect: () => void): () => void {
  activeSocketReconnect = reconnect;
  return () => { if (activeSocketReconnect === reconnect) activeSocketReconnect = null; };
}

export function reconnectMobileSocket(): void {
  activeSocketReconnect?.();
}

export function stopMobileSocket(): void {
  activeSocketStop?.();
}

export const useMobileSessionStore = create<MobileSessionState>((set, get) => ({
  authStatus: "hydrating",
  pushStatus: "idle",
  signingOut: false,
  pushMessage: null,

  hydrateSession: async () => {
    try {
      await prepareSecureStorage();
      const present = await hasStoredSession();
      set({ authStatus: present ? "authenticated" : "unauthenticated" });
    } catch {
      try {
        await secureStoreTokenAdapter.clearTokens();
      } catch {
        // Ignore SecureStore cleanup failures when falling back to unauthenticated
      }
      set({ authStatus: "unauthenticated" });
    }
  },

  markAuthenticated: () => {
    set({ authStatus: "authenticated" });
  },

  refreshPushRegistration: async () => {
    const outcome = await registerMobilePushNotifications();
    set({
      pushStatus: outcome.status,
      pushMessage: outcome.message,
    });
  },

  signOut: async () => {
    if (get().signingOut) return;
    set({ signingOut: true });
    activeSocketStop?.();
    await unregisterMobilePushNotifications().catch(() => {});
    try {
      await apiClient.logout();
    } catch {
      // Continue local logout if the server is unavailable.
    }
    await Promise.resolve(secureStoreTokenAdapter.clearTokens()).catch(() => {});
    await clearVoicePreviewCache();
    familyStore.getState().reset();
    set({
      authStatus: "unauthenticated",
      pushStatus: "idle",
      pushMessage: null,
      signingOut: false,
    });
  },

  handleUnauthorized: async () => {
    if (get().signingOut || get().authStatus === "unauthenticated") return;
    set({ authStatus: "unauthenticated" });
    activeSocketStop?.();
    const [owner, pushToken] = await Promise.all([
      getStoredPushOwner().catch(() => null),
      getStoredPushToken().catch(() => null),
    ]);
    if (owner !== null && pushToken) {
      await queuePushUnregister({ owner, token: pushToken }).catch(() => {});
    }
    await Promise.allSettled([secureStoreTokenAdapter.clearTokens(), clearStoredPushToken(), clearVoicePreviewCache()]);
    familyStore.getState().reset();
    set({
      authStatus: "unauthenticated",
      pushStatus: "idle",
      pushMessage: null,
    });
  },
}));
