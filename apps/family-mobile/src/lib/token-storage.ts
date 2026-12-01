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
  let loadedAccess = false;
  let loadedRefresh = false;
  let tokenGen = 0;
  let writes = Promise.resolve();

  function enqueue(write: () => Promise<void>): Promise<void> {
    const done = writes.then(write);
    writes = done.catch(() => {});
    return done;
  }

  return {
    getAccessToken: async () => {
      if (loadedAccess) return memoryAccess;
      const gen = tokenGen;
      const stored = await store.getItemAsync(SECURE_KEY_ACCESS);
      if (gen === tokenGen) {
        memoryAccess = stored;
        loadedAccess = true;
      }
      return memoryAccess;
    },
    getRefreshToken: async () => {
      if (loadedRefresh) return memoryRefresh;
      const gen = tokenGen;
      const stored = await store.getItemAsync(SECURE_KEY_REFRESH);
      if (gen === tokenGen) {
        memoryRefresh = stored;
        loadedRefresh = true;
      }
      return memoryRefresh;
    },
    setTokens: (tokens: TokenPair) => {
      ++tokenGen;
      loadedAccess = loadedRefresh = true;
      memoryAccess = tokens.accessToken;
      memoryRefresh = tokens.refreshToken;
      return enqueue(async () => {
        await store.setItemAsync(SECURE_KEY_ACCESS, tokens.accessToken);
        if (tokens.refreshToken) await store.setItemAsync(SECURE_KEY_REFRESH, tokens.refreshToken);
        else await store.deleteItemAsync(SECURE_KEY_REFRESH);
      });
    },
    clearTokens: () => {
      ++tokenGen;
      loadedAccess = loadedRefresh = true;
      memoryAccess = memoryRefresh = null;
      return enqueue(async () => {
        await Promise.all([
          store.deleteItemAsync(SECURE_KEY_ACCESS),
          store.deleteItemAsync(SECURE_KEY_REFRESH),
        ]);
      });
    },
  };
}
