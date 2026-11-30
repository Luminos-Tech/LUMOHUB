import type { TokenPair, TokenStorageAdapter } from "@lumohub/family-shared";

export const SECURE_KEY_ACCESS = "lumo_v2_access_token";
export const SECURE_KEY_REFRESH = "lumo_v2_refresh_token";
export const SECURE_KEY_PUSH_TOKEN = "lumo_v2_push_token";

export interface SecureKeyValueStore {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

export function createSecureStoreTokenAdapter(store: SecureKeyValueStore): TokenStorageAdapter {
  let memoryAccess: string | null = null;
  let memoryRefresh: string | null = null;

  return {
    getAccessToken: async () => {
      if (memoryAccess !== null) return memoryAccess;
      const stored = await store.getItemAsync(SECURE_KEY_ACCESS);
      memoryAccess = stored;
      return stored;
    },
    getRefreshToken: async () => {
      if (memoryRefresh !== null) return memoryRefresh;
      const stored = await store.getItemAsync(SECURE_KEY_REFRESH);
      memoryRefresh = stored;
      return stored;
    },
    setTokens: async (tokens: TokenPair) => {
      memoryAccess = tokens.accessToken;
      memoryRefresh = tokens.refreshToken;
      await store.setItemAsync(SECURE_KEY_ACCESS, tokens.accessToken);
      if (tokens.refreshToken) {
        await store.setItemAsync(SECURE_KEY_REFRESH, tokens.refreshToken);
      } else {
        await store.deleteItemAsync(SECURE_KEY_REFRESH);
      }
    },
    clearTokens: async () => {
      memoryAccess = null;
      memoryRefresh = null;
      await Promise.all([
        store.deleteItemAsync(SECURE_KEY_ACCESS),
        store.deleteItemAsync(SECURE_KEY_REFRESH),
      ]);
    },
  };
}
