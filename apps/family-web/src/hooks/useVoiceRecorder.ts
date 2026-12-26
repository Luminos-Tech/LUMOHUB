"use client";

import { useEffect, useRef, useState } from "react";

interface UseVoiceRecorderOptions {
  maxSeconds: number;
  onRecorded: (blob: Blob) => Promise<void>;
  onError: (message: string) => void;
}

export function useVoiceRecorder({
  maxSeconds,
  onRecorded,
  onError,
}: UseVoiceRecorderOptions) {
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelledRef = useRef(false);
  const unmountedRef = useRef(false);
  const startingRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  const onErrorRef = useRef(onError);
  const stopRef = useRef<() => void>(() => {});
  onRecordedRef.current = onRecorded;
  onErrorRef.current = onError;

  const releaseTracks = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      cancelledRef.current = true;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current) {
        recorderRef.current.onstop = null;
        if (recorderRef.current.state !== "inactive") {
          try {
            recorderRef.current.stop();
          } catch {
            // Ignore recorder stop errors during unmount
          }
        }
      }
      releaseTracks();
    };
  }, []);

  const stop = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };
  stopRef.current = stop;

  const cancel = () => {
    cancelledRef.current = true;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current) {
      recorderRef.current.onstop = null;
      if (recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors
        }
      }
      recorderRef.current = null;
    }
    releaseTracks();
    chunksRef.current = [];
    setRecording(false);
    setElapsedMs(0);
  };

  const start = async () => {
    if (recording || startingRef.current) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      onErrorRef.current(
        "Trình duyệt chưa hỗ trợ ghi âm trực tiếp. Bạn có thể chọn tệp âm thanh sẵn có."
      );
      return;
    }
    startingRef.current = true;
    cancelledRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (unmountedRef.current || cancelledRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (streamRef.current === stream) streamRef.current = null;
        if (cancelledRef.current || unmountedRef.current) return;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size > 0) void onRecordedRef.current(blob);
      };

      const startedAt = Date.now();
      setElapsedMs(0);
      setRecording(true);
      recorder.start();

      timerRef.current = setInterval(() => {
        const diff = Date.now() - startedAt;
        setElapsedMs(diff);
        if (diff >= maxSeconds * 1000) {
          stopRef.current();
        }
      }, 250);
    } catch {
      releaseTracks();
      onErrorRef.current(
        "Chưa được cấp quyền micro. Vui lòng bật quyền micro hoặc chọn tệp ghi âm."
      );
    } finally {
      startingRef.current = false;
    }
  };

  return { recording, elapsedMs, start, stop, cancel };
}
