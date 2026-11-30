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

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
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

  const start = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      onError(
        "Trình duyệt chưa hỗ trợ ghi âm trực tiếp. Bạn có thể chọn tệp âm thanh sẵn có."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size > 0) void onRecorded(blob);
      };

      const startedAt = Date.now();
      setElapsedMs(0);
      setRecording(true);
      recorder.start();

      timerRef.current = setInterval(() => {
        const diff = Date.now() - startedAt;
        setElapsedMs(diff);
        if (diff >= maxSeconds * 1000) {
          stop();
        }
      }, 250);
    } catch {
      onError(
        "Chưa được cấp quyền micro. Vui lòng bật quyền micro hoặc chọn tệp ghi âm."
      );
    }
  };

  return { recording, elapsedMs, start, stop };
}
