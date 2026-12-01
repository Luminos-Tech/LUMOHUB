import { useCallback, useMemo } from "react";
import type * as ExpoAudioNamespace from "expo-audio";

export type ExpoAudioModule = typeof ExpoAudioNamespace;

export const EXPO_AUDIO_UNAVAILABLE_MSG =
  "Ghi âm và nghe thử trực tiếp cần bản Development Build (Expo Go SDK 52 chưa tích hợp module ExpoAudio). Bạn vẫn có thể phát lời nhắn trực tiếp trên LUMO Hub.";

let cachedChecked = false;
let cachedModule: ExpoAudioModule | null = null;

/**
 * Safely loads `expo-audio` only when the native `ExpoAudio` module exists in the host binary.
 */
export function getExpoAudioModule(): ExpoAudioModule | null {
  if (cachedChecked) return cachedModule;
  cachedChecked = true;
  try {
    const mod = require("expo-audio") as ExpoAudioModule;
    if (
      mod &&
      typeof mod.useAudioPlayer === "function" &&
      typeof mod.useAudioRecorder === "function"
    ) {
      cachedModule = mod;
    }
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

const expoAudio = getExpoAudioModule();

export interface MobileAudioPlayerControls {
  isNativeAvailable: boolean;
  playing: boolean;
  didJustFinish: boolean;
  pause: () => void;
  play: () => void;
  replace: (source: { uri: string }) => void;
  seekTo: (seconds: number) => Promise<void>;
  setPlaybackMode: () => Promise<void>;
}

function useNativeAudioPlayer(): MobileAudioPlayerControls {
  const mod = expoAudio!;
  const player = mod.useAudioPlayer(null);
  const status = mod.useAudioPlayerStatus(player);

  const pause = useCallback(() => {
    player.pause();
  }, [player]);

  const play = useCallback(() => {
    player.play();
  }, [player]);

  const replace = useCallback(
    (source: { uri: string }) => {
      player.replace(source);
    },
    [player]
  );

  const seekTo = useCallback(
    async (seconds: number) => {
      await player.seekTo(seconds);
    },
    [player]
  );

  const setPlaybackMode = useCallback(async () => {
    await expoAudio!.setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    });
  }, []);

  return useMemo(
    () => ({
      isNativeAvailable: true,
      playing: status.playing,
      didJustFinish: status.didJustFinish,
      pause,
      play,
      replace,
      seekTo,
      setPlaybackMode,
    }),
    [status.playing, status.didJustFinish, pause, play, replace, seekTo, setPlaybackMode]
  );
}

function useFallbackAudioPlayer(): MobileAudioPlayerControls {
  return useMemo(
    () => ({
      isNativeAvailable: false,
      playing: false,
      didJustFinish: false,
      pause: () => {},
      play: () => {},
      replace: () => {},
      seekTo: async () => {},
      setPlaybackMode: async () => {},
    }),
    []
  );
}

export const useMobileAudioPlayer: () => MobileAudioPlayerControls = expoAudio
  ? useNativeAudioPlayer
  : useFallbackAudioPlayer;
