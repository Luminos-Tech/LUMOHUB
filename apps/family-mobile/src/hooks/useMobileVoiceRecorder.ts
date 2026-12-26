import { useCallback, useEffect, useRef, useState } from "react";
import type { RecordingOptions } from "expo-audio";
import {
  EXPO_AUDIO_UNAVAILABLE_MSG,
  type ExpoAudioModule,
  getExpoAudioModule,
} from "@/lib/expo-audio-runtime";

import { discardLocalVoiceFile } from "@/lib/voice-audio";

const expoAudio = getExpoAudioModule();

function buildFallbackRecordingOptions(mod: ExpoAudioModule): RecordingOptions {
  return {
    extension: ".m4a",
    sampleRate: 44100,
    numberOfChannels: 1,
    bitRate: 128000,
    android: {
      outputFormat: "mpeg4",
      audioEncoder: "aac",
    },
    ios: {
      outputFormat: mod.IOSOutputFormat.MPEG4AAC,
      audioQuality: mod.AudioQuality.MAX,
      linearPCMBitDepth: 16,
      linearPCMIsBigEndian: false,
      linearPCMIsFloat: false,
    },
  };
}

export interface RecordedVoiceDraft {
  uri: string;
  durationMs: number;
}

interface UseMobileVoiceRecorderOptions {
  maxSeconds: number;
  onRecorded: (draft: RecordedVoiceDraft) => void;
  onError: (msg: string) => void;
}

function useNativeVoiceRecorder({
  maxSeconds,
  onRecorded,
  onError,
}: UseMobileVoiceRecorderOptions) {
  const mod = expoAudio!;
  const preset = mod.RecordingPresets["HIGH_QUALITY"] ?? buildFallbackRecordingOptions(mod);
  const recorder = mod.useAudioRecorder(preset);
  const recorderState = mod.useAudioRecorderState(recorder, 200);

  const [permissionDenied, setPermissionDenied] = useState(false);
  const autoStopTriggeredRef = useRef(false);
  const mountedRef = useRef(false);
  const stopInProgressRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const isRecordingRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  const onErrorRef = useRef(onError);
  onRecordedRef.current = onRecorded;
  onErrorRef.current = onError;
  isRecordingRef.current = recorderState.isRecording;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (isRecordingRef.current && !stopInProgressRef.current) {
        void recorder.stop().then(() => {
          if (recorder.uri) return discardLocalVoiceFile(recorder.uri);
        }).catch(() => {});
        void expoAudio!.setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});
      }
    };
  }, [recorder]);

  const stopRecording = useCallback(async () => {
    if (stopInProgressRef.current) return;
    stopInProgressRef.current = true;
    try {
      const elapsed = startedAtRef.current ? Date.now() - startedAtRef.current : 0;
      const durationMs = Math.max(recorderState.durationMillis || 0, elapsed);
      startedAtRef.current = null;
      await recorder.stop();
      await expoAudio!.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      const uri = recorder.uri;
      if (!uri) {
        onErrorRef.current("Không thu được tệp âm thanh. Vui lòng thử lại.");
        return;
      }
      if (!mountedRef.current) {
        await discardLocalVoiceFile(uri);
        return;
      }
      if (durationMs < 500) {
        await discardLocalVoiceFile(uri);
        onErrorRef.current("Bản ghi âm quá ngắn, vui lòng nói ít nhất 1 giây.");
        return;
      }
      onRecordedRef.current({ uri, durationMs });
    } catch {
      onErrorRef.current("Có lỗi khi dừng ghi âm, vui lòng thử lại.");
    } finally {
      stopInProgressRef.current = false;
      autoStopTriggeredRef.current = false;
    }
  }, [recorder, recorderState.durationMillis]);

  useEffect(() => {
    if (
      recorderState.isRecording &&
      recorderState.durationMillis >= maxSeconds * 1000 &&
      !autoStopTriggeredRef.current
    ) {
      autoStopTriggeredRef.current = true;
      void stopRecording();
    }
  }, [recorderState.isRecording, recorderState.durationMillis, maxSeconds, stopRecording]);

  const startRecording = useCallback(async () => {
    if (isRecordingRef.current) return;
    autoStopTriggeredRef.current = false;
    setPermissionDenied(false);
    try {
      const perm = await expoAudio!.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setPermissionDenied(true);
        onErrorRef.current(
          "Ứng dụng cần quyền Micro để ghi âm. Hãy bật quyền trong Cài đặt thiết bị."
        );
        return;
      }
      await expoAudio!.setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      startedAtRef.current = Date.now();
      recorder.record();
    } catch {
      startedAtRef.current = null;
      void expoAudio!.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => {});
      onErrorRef.current("Không khởi động được micro trên thiết bị này.");
    }
  }, [recorder]);

  return {
    isRecording: recorderState.isRecording,
    elapsedMs: recorderState.durationMillis,
    permissionDenied,
    startRecording,
    stopRecording,
  };
}

function useFallbackVoiceRecorder({ onError }: UseMobileVoiceRecorderOptions) {
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const startRecording = useCallback(async () => {
    onErrorRef.current(EXPO_AUDIO_UNAVAILABLE_MSG);
  }, []);

  const stopRecording = useCallback(async () => {}, []);

  return {
    isRecording: false,
    elapsedMs: 0,
    permissionDenied: false,
    startRecording,
    stopRecording,
  };
}

export const useMobileVoiceRecorder = expoAudio
  ? useNativeVoiceRecorder
  : useFallbackVoiceRecorder;
