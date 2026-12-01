"use client";

import { useEffect, useState } from "react";
import { apiClient, ApiError } from "@/lib/api-client";

export function SavedVoicePlayer({ voiceId }: { voiceId: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | undefined;
    void apiClient.fetchVoiceBlob(voiceId).then((blob) => {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch((failure) => {
      if (!cancelled) setError(failure instanceof ApiError ? failure.message : "Chưa tải được bản thu.");
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [voiceId]);

  return url
    ? <audio controls preload="none" src={url} className="w-full" />
    : <p role="status" className="text-sm text-ink-secondary">{error ?? "Đang tải bản thu…"}</p>;
}
