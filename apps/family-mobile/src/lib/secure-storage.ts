import * as FileSystem from "expo-file-system";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  createSecureStoreTokenAdapter,
  SECURE_KEY_PUSH_TOKEN,
  type SecureKeyValueStore,
} from "@/lib/token-storage";

const SECURE_KEY_PUSH_OWNER = "lumo_v2_push_owner";
const SECURE_KEY_PENDING_PUSH = "lumo_v2_pending_push_unregister";

type PendingPush = { owner: number; token: string };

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

export async function setStoredPushToken(token: string, owner?: number): Promise<void> {
  if (owner !== undefined) await expoSecureBackend.setItemAsync(SECURE_KEY_PUSH_OWNER, String(owner));
  await expoSecureBackend.setItemAsync(SECURE_KEY_PUSH_TOKEN, token);
}

export async function clearStoredPushToken(): Promise<void> {
  await Promise.all([
    expoSecureBackend.deleteItemAsync(SECURE_KEY_PUSH_TOKEN),
    expoSecureBackend.deleteItemAsync(SECURE_KEY_PUSH_OWNER),
  ]);
}

export async function getStoredPushOwner(): Promise<number | null> {
  const stored = await expoSecureBackend.getItemAsync(SECURE_KEY_PUSH_OWNER);
  const owner = Number(stored);
  return Number.isSafeInteger(owner) && owner > 0 ? owner : null;
}

async function readPendingPush(): Promise<PendingPush[]> {
  const raw = await expoSecureBackend.getItemAsync(SECURE_KEY_PENDING_PUSH);
  if (!raw) return [];
  try { return JSON.parse(raw) as PendingPush[]; } catch { return []; }
}

export async function queuePushUnregister(entry: PendingPush): Promise<void> {
  const pending = (await readPendingPush()).filter((item) => item.owner !== entry.owner || item.token !== entry.token);
  await expoSecureBackend.setItemAsync(SECURE_KEY_PENDING_PUSH, JSON.stringify([...pending.slice(-7), entry]));
}

export async function flushPushUnregister(owner: number, unregister: (token: string) => Promise<unknown>): Promise<void> {
  const pending = await readPendingPush();
  const remaining: PendingPush[] = [];
  for (const entry of pending) {
    if (entry.owner !== owner) { remaining.push(entry); continue; }
    try { await unregister(entry.token); } catch { remaining.push(entry); }
  }
  if (remaining.length !== pending.length) {
    if (remaining.length) await expoSecureBackend.setItemAsync(SECURE_KEY_PENDING_PUSH, JSON.stringify(remaining));
    else await expoSecureBackend.deleteItemAsync(SECURE_KEY_PENDING_PUSH);
  }
}

let installationCheck: Promise<void> | null = null;

export function prepareSecureStorage(): Promise<void> {
  if (Platform.OS !== "ios" || !FileSystem.documentDirectory) return Promise.resolve();
  const sentinel = `${FileSystem.documentDirectory}lumo-install-v2`;
  installationCheck ??= (async () => {
    if ((await FileSystem.getInfoAsync(sentinel)).exists) return;
    await Promise.all([
      secureStoreTokenAdapter.clearTokens(), clearStoredPushToken(),
      expoSecureBackend.deleteItemAsync(SECURE_KEY_PENDING_PUSH),
    ]);
    await FileSystem.writeAsStringAsync(sentinel, "1");
  })().catch((error) => {
    installationCheck = null;
    throw error;
  });
  return installationCheck;
}

export async function hasStoredSession(): Promise<boolean> {
  const [access, refresh] = await Promise.all([
    secureStoreTokenAdapter.getAccessToken(),
    secureStoreTokenAdapter.getRefreshToken(),
  ]);
  return Boolean(access || refresh);
}
