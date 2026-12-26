"use client";

import { apiClient } from "@/lib/api-client";

export async function unregisterCurrentWebPush(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    if (sub.endpoint) {
      await apiClient.unregisterWebPushSubscription({ endpoint: sub.endpoint }).catch(() => {});
    }
    await sub.unsubscribe().catch(() => {});
  } catch {
    // Ignore browser push teardown errors during sign-out
  }
}
