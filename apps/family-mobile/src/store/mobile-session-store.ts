import { create } from "zustand";
import { apiClient } from "@/lib/api-client";
import {
  registerMobilePushNotifications,
  unregisterMobilePushNotifications,
  type PushRegistrationStatus,
} from "@/lib/push-notifications";
import {
  clearStoredPushToken,
  hasStoredSession,
  secureStoreTokenAdapter,
} from "@/lib/secure-storage";
import { clearVoicePreviewCache } from "@/lib/voice-audio";
import { familyStore } from "@/store/family-store";

export type AuthSessionStatus = "hydrating" | "authenticated" | "unauthenticated";

interface MobileSessionState {
  authStatus: AuthSessionStatus;
  pushStatus: PushRegistrationStatus;
  pushMessage: string | null;
  hydrateSession: () => Promise<void>;
  markAuthenticated: () => void;
  refreshPushRegistration: () => Promise<void>;
  signOut: () => Promise<void>;
  handleUnauthorized: () => void;
}

export const useMobileSessionStore = create<MobileSessionState>((set) => ({
  authStatus: "hydrating",
  pushStatus: "idle",
  pushMessage: null,

  hydrateSession: async () => {
    try {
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
    await unregisterMobilePushNotifications();
    try {
      await apiClient.logout();
    } catch {
      await secureStoreTokenAdapter.clearTokens();
    }
    await clearVoicePreviewCache();
    familyStore.getState().reset();
    set({
      authStatus: "unauthenticated",
      pushStatus: "idle",
      pushMessage: null,
    });
  },

  handleUnauthorized: () => {
    void secureStoreTokenAdapter.clearTokens();
    void clearStoredPushToken();
    void clearVoicePreviewCache();
    familyStore.getState().reset();
    set({
      authStatus: "unauthenticated",
      pushStatus: "idle",
      pushMessage: null,
    });
  },
}));
