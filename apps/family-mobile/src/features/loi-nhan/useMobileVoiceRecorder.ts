import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioQuality,
  IOSOutputFormat,
  RecordingPresets,
  type RecordingOptions,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";

const FALLBACK_RECORDING_OPTIONS: RecordingOptions = {
  extension: ".m4a",
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 128000,
  android: {
    outputFormat: "mpeg4",
    audioEncoder: "aac",
  },
  ios: {
    outputFormat: IOSOutputFormat.MPEG4AAC,
    audioQuality: AudioQuality.MAX,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
};

export interface RecordedVoiceDraft {
  uri: string;
  durationMs: number;
}

interface UseMobileVoiceRecorderOptions {
  maxSeconds: number;
  onRecorded: (draft: RecordedVoiceDraft) => void;
  onError: (msg: string) => void;
}

export function useMobileVoiceRecorder({
  maxSeconds,
  onRecorded,
  onError,
}: UseMobileVoiceRecorderOptions) {
  const preset = RecordingPresets["HIGH_QUALITY"] ?? FALLBACK_RECORDING_OPTIONS;
  const recorder = useAudioRecorder(preset);
  const recorderState = useAudioRecorderState(recorder, 200);

  const [permissionDenied, setPermissionDenied] = useState(false);
  const autoStopTriggeredRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const isRecordingRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  const onErrorRef = useRef(onError);
  onRecordedRef.current = onRecorded;
  onErrorRef.current = onError;
  isRecordingRef.current = recorderState.isRecording;

  useEffect(() => {
    return () => {
      if (isRecordingRef.current) {
        void recorder.stop().catch(() => {});
        void setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});
      }
    };
  }, [recorder]);

  const stopRecording = useCallback(async () => {
    try {
      const elapsed = startedAtRef.current ? Date.now() - startedAtRef.current : 0;
      const durationMs = Math.max(recorderState.durationMillis || 0, elapsed);
      startedAtRef.current = null;
      await recorder.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      const uri = recorder.uri;
      if (!uri) {
        onErrorRef.current("Không thu được tệp âm thanh. Vui lòng thử lại.");
        return;
      }
      if (durationMs < 500) {
        onErrorRef.current("Bản ghi âm quá ngắn, vui lòng nói ít nhất 1 giây.");
        return;
      }
      onRecordedRef.current({ uri, durationMs });
    } catch {
      onErrorRef.current("Có lỗi khi dừng ghi âm, vui lòng thử lại.");
    } finally {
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
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setPermissionDenied(true);
        onErrorRef.current(
          "Ứng dụng cần quyền Micro để ghi âm. Hãy bật quyền trong Cài đặt thiết bị."
        );
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      startedAtRef.current = Date.now();
      recorder.record();
    } catch {
      startedAtRef.current = null;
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
