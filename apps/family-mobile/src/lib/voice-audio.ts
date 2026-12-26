import * as FileSystem from "expo-file-system";
import type { VoiceUploadFile, VoiceUploadSlot } from "@lumohub/family-shared";
import { ApiError, apiClient } from "@/lib/api-client";
import { getApiV2BaseUrl } from "@/lib/env";
import { secureStoreTokenAdapter } from "@/lib/secure-storage";

function voiceCacheDir(): string | null {
  if (!FileSystem.cacheDirectory) return null;
  return `${FileSystem.cacheDirectory}lumo-voices/`;
}

export async function discardLocalVoiceFile(uri: string): Promise<void> {
  if (uri.startsWith("file://")) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}

export async function downloadProtectedVoicePreview(voiceId: number): Promise<string> {
  const dir = voiceCacheDir();
  if (!dir) {
    throw new Error("Thiết bị chưa sẵn sàng bộ nhớ đệm âm thanh.");
  }
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const targetUri = `${dir}voice-${voiceId}-${unique}.wav`;
  const partialUri = `${targetUri}.part`;
  const url = `${getApiV2BaseUrl()}/voice-messages/${voiceId}/stream`;

  const tryDownload = async (retried: boolean): Promise<string> => {
    const token = await secureStoreTokenAdapter.getAccessToken();
    const res = await FileSystem.downloadAsync(url, partialUri, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (res.status === 401 && !retried) {
      await discardLocalVoiceFile(partialUri);
      await apiClient.getMe();
      return tryDownload(true);
    }
    if (res.status < 200 || res.status >= 300) {
      await discardLocalVoiceFile(partialUri);
      throw new ApiError(
        "VOICE_STREAM_FAILED",
        "Không tải được bản ghi âm để nghe thử.",
        res.status
      );
    }
    await FileSystem.moveAsync({ from: res.uri, to: targetUri });
    return targetUri;
  };

  try {
    return await tryDownload(false);
  } catch (error) {
    await Promise.all([discardLocalVoiceFile(partialUri), discardLocalVoiceFile(targetUri)]);
    throw error;
  }
}

export async function clearVoicePreviewCache(): Promise<void> {
  const dir = voiceCacheDir();
  if (!dir) return;
  try {
    const info = await FileSystem.getInfoAsync(dir);
    if (info.exists) {
      await FileSystem.deleteAsync(dir, { idempotent: true });
    }
  } catch {
    // Ignore cache cleanup errors
  }
}

export function buildMobileVoiceUploadFile(uri: string, slotKey: VoiceUploadSlot): VoiceUploadFile {
  const clean = uri.split("?")[0] ?? uri;
  const lower = clean.toLowerCase();
  let ext = "m4a";
  let type = "audio/mp4";
  if (lower.endsWith(".wav")) {
    ext = "wav";
    type = "audio/wav";
  } else if (lower.endsWith(".caf")) {
    ext = "caf";
    type = "audio/x-caf";
  } else if (lower.endsWith(".3gp")) {
    ext = "3gp";
    type = "audio/3gpp";
  }
  return {
    uri,
    name: `${slotKey}.${ext}`,
    type,
  };
}
