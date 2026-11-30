"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, RefreshCw } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

export function WebPushCard() {
  const [supported, setSupported] = useState(true);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [vapidEnabled, setVapidEnabled] = useState<boolean | null>(null);
  const [vapidKey, setVapidKey] = useState<string | null>(null);
  const [subscribedEndpoint, setSubscribedEndpoint] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const inspectState = useCallback(async () => {
    setLoading(true);
    try {
      const hasApis =
        typeof window !== "undefined" &&
        "Notification" in window &&
        "serviceWorker" in navigator &&
        "PushManager" in window;
      setSupported(hasApis);
      if (!hasApis) {
        setLoading(false);
        return;
      }

      setPermission(Notification.permission);
      const vapid = await apiClient.getVapidPublicKey();
      setVapidEnabled(vapid.enabled);
      setVapidKey(vapid.public_key);

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      setSubscribedEndpoint(existing ? existing.endpoint : null);
    } catch (err) {
      setFeedback({
        type: "err",
        msg:
          err instanceof ApiError
            ? err.message
            : "Chưa kiểm tra được trạng thái thông báo đẩy trình duyệt.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void inspectState();
  }, [inspectState]);

  const handleSubscribe = async () => {
    if (!supported || !vapidEnabled || !vapidKey) return;
    setBusy(true);
    setFeedback(null);
    try {
      const nextPermission = await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== "granted") {
        setFeedback({
          type: "err",
          msg: "Trình duyệt chưa được cấp quyền thông báo. Vui lòng bật trong Cài đặt trang web.",
        });
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });
      }
      const json = sub.toJSON();
      const p256dh = json.keys?.p256dh ?? "";
      const auth = json.keys?.auth ?? "";
      if (!sub.endpoint || !p256dh || !auth) {
        setFeedback({ type: "err", msg: "Trình duyệt không trả đủ khóa mã hóa Web Push." });
        return;
      }
      await apiClient.registerWebPushSubscription({ endpoint: sub.endpoint, keys: { p256dh, auth } });
      setSubscribedEndpoint(sub.endpoint);
      setFeedback({ type: "ok", msg: "Đã bật thông báo khẩn cấp & nhắc nhở trên trình duyệt này." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Không thể đăng ký thông báo đẩy Web Push lúc này.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = sub?.endpoint ?? subscribedEndpoint;
      if (endpoint) await apiClient.unregisterWebPushSubscription({ endpoint });
      if (sub) await sub.unsubscribe();
      setSubscribedEndpoint(null);
      setFeedback({ type: "ok", msg: "Đã tắt thông báo trình duyệt trên thiết bị này." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Không thể hủy đăng ký thông báo trình duyệt.",
      });
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = !supported
    ? { tone: "offline" as const, label: "Không hỗ trợ" }
    : vapidEnabled === false || !vapidKey
      ? { tone: "warn" as const, label: "Chưa bật VAPID" }
      : permission === "denied"
        ? { tone: "danger" as const, label: "Đang bị chặn" }
        : subscribedEndpoint
          ? { tone: "safe" as const, label: "Đang bật" }
          : { tone: "offline" as const, label: "Chưa bật" };

  return (
    <div className="lumo-card p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <span className="h-9 w-9 rounded-subcard bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Bell aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm sm:text-[15px] font-semibold text-ink">
              Thông báo trình duyệt (Web Push)
            </p>
            <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
              Nhận cảnh báo khẩn cấp và điểm danh ngay cả khi đóng tab.
            </p>
          </div>
        </div>
        <StatusBadge tone={statusBadge.tone} label={statusBadge.label} />
      </div>

      {!loading && (!supported || !vapidEnabled || !vapidKey || permission === "denied") ? (
        <p className="rounded-subcard bg-surface-elevated px-3.5 py-2.5 text-xs text-ink-secondary">
          {!supported
            ? "Trình duyệt hiện tại chưa hỗ trợ Push API. Trên iPhone/iPad, hãy cài trang web ra Màn hình chính trước."
            : !vapidEnabled || !vapidKey
              ? "Máy chủ chưa kích hoạt khóa thông báo trình duyệt (VAPID). Bạn có thể dùng app di động LUMO Family hoặc nhờ quản trị viên bật Web Push."
              : "Quyền thông báo đang bị trình duyệt chặn. Hãy bật lại Cho phép ở thanh địa chỉ rồi bấm Kiểm tra lại."}
        </p>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={`rounded-subcard px-3.5 py-2 text-sm font-semibold ${
            feedback.type === "err" ? "bg-danger-soft text-danger" : "bg-safe-soft text-safe"
          }`}
        >
          {feedback.msg}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {supported && vapidEnabled && vapidKey && permission !== "denied" ? (
          subscribedEndpoint ? (
            <TouchButton variant="secondary" loading={busy} onClick={() => void handleUnsubscribe()}>
              <BellOff aria-hidden="true" className="h-4 w-4" />
              <span>Tắt thông báo</span>
            </TouchButton>
          ) : (
            <TouchButton variant="primary" loading={busy} onClick={() => void handleSubscribe()}>
              <Bell aria-hidden="true" className="h-4 w-4" />
              <span>Bật thông báo</span>
            </TouchButton>
          )
        ) : null}

        <TouchButton variant="ghost" disabled={busy} onClick={() => void inspectState()}>
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          <span>Kiểm tra lại</span>
        </TouchButton>
      </div>
    </div>
  );
}
