import * as SecureStore from "expo-secure-store";
import {
  createSecureStoreTokenAdapter,
  SECURE_KEY_PUSH_TOKEN,
  type SecureKeyValueStore,
} from "@/lib/token-storage";

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const expoSecureBackend: SecureKeyValueStore = {
  getItemAsync: (key) => SecureStore.getItemAsync(key, SECURE_OPTIONS),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value, SECURE_OPTIONS),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key, SECURE_OPTIONS),
};

export const secureStoreTokenAdapter = createSecureStoreTokenAdapter(expoSecureBackend);

export async function getStoredPushToken(): Promise<string | null> {
  return expoSecureBackend.getItemAsync(SECURE_KEY_PUSH_TOKEN);
}

export async function setStoredPushToken(token: string): Promise<void> {
  await expoSecureBackend.setItemAsync(SECURE_KEY_PUSH_TOKEN, token);
}

export async function clearStoredPushToken(): Promise<void> {
  await expoSecureBackend.deleteItemAsync(SECURE_KEY_PUSH_TOKEN);
}

export async function hasStoredSession(): Promise<boolean> {
  const [access, refresh] = await Promise.all([
    secureStoreTokenAdapter.getAccessToken(),
    secureStoreTokenAdapter.getRefreshToken(),
  ]);
  return Boolean(access || refresh);
}
