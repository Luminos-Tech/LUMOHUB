"use client";

import React, { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { Bell, RefreshCw } from "lucide-react";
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
        msg: err instanceof ApiError ? err.message : "Chưa kiểm tra được trạng thái thông báo trình duyệt.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void inspectState();
  }, [inspectState]);

  const handleToggle = async () => {
    if (!supported || !vapidEnabled || !vapidKey || permission === "denied") return;
    setBusy(true);
    setFeedback(null);
    try {
      if (subscribedEndpoint) {
        const reg =
          (await navigator.serviceWorker.getRegistration("/")) ??
          (await navigator.serviceWorker.getRegistration());
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        const endpoint = sub?.endpoint ?? subscribedEndpoint;
        if (endpoint) await apiClient.unregisterWebPushSubscription({ endpoint });
        if (sub) await sub.unsubscribe();
        setSubscribedEndpoint(null);
        setFeedback({ type: "ok", msg: "Đã tắt thông báo khẩn cấp trên thiết bị này." });
        return;
      }

      const nextPermission = await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== "granted") {
        setFeedback({ type: "err", msg: "Trình duyệt chưa cấp quyền thông báo. Vui lòng bật trong Cài đặt trang web." });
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
        setFeedback({ type: "err", msg: "Trình duyệt chưa trả đủ thông tin đăng ký nhận thông báo." });
        return;
      }
      await apiClient.registerWebPushSubscription({ endpoint: sub.endpoint, keys: { p256dh, auth } });
      setSubscribedEndpoint(sub.endpoint);
      setFeedback({ type: "ok", msg: "Đã bật thông báo khẩn cấp & nhắc nhở trên thiết bị này." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể cập nhật thông báo lúc này." });
    } finally {
      setBusy(false);
    }
  };

  const canSwitch = !loading && supported && Boolean(vapidEnabled && vapidKey) && permission !== "denied";
  const showBlockedHint = !loading && (!supported || !vapidEnabled || !vapidKey || permission === "denied");
  const isEnabled = Boolean(subscribedEndpoint);

  const badge = !supported
    ? { tone: "offline" as const, label: "Chưa hỗ trợ" }
    : vapidEnabled === false || !vapidKey
      ? { tone: "warn" as const, label: "Chưa sẵn sàng" }
      : permission === "denied"
        ? { tone: "danger" as const, label: "Đang bị chặn" }
        : isEnabled
          ? { tone: "safe" as const, label: "Đang bật" }
          : { tone: "offline" as const, label: "Đang tắt" };

  return (
    <section className="pt-4 border-t border-border space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="h-9 w-9 rounded-subcard bg-accent-soft text-accent-ink flex items-center justify-center shrink-0">
            <Bell aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-ink">Thông báo khẩn cấp trên thiết bị này</p>
              <StatusBadge tone={badge.tone} label={badge.label} />
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              Nhận cảnh báo khẩn cấp và điểm danh ngay cả khi đóng tab.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          aria-label="Bật tắt thông báo khẩn cấp trên thiết bị này"
          disabled={!canSwitch || busy}
          onClick={() => void handleToggle()}
          className={clsx(
            "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50",
            isEnabled ? "bg-accent" : "bg-bg-muted"
          )}
        >
          <span
            aria-hidden="true"
            className={clsx(
              "inline-block h-5 w-5 rounded-full bg-on-accent shadow-sm transition-transform duration-200",
              isEnabled ? "translate-x-6" : "translate-x-1"
            )}
          />
        </button>
      </div>

      {showBlockedHint ? (
        <div className="pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <p className="flex-1 min-w-[180px] leading-relaxed">
            {!supported
              ? "Trình duyệt này chưa hỗ trợ thông báo đẩy. Trên iPhone/iPad, hãy thêm trang web ra Màn hình chính trước."
              : !vapidEnabled || !vapidKey
                ? "Thông báo trình duyệt chưa kích hoạt trên máy chủ này. Bạn có thể nhận cảnh báo qua ứng dụng LUMO Family."
                : "Quyền thông báo đang bị chặn trên trình duyệt. Hãy bật Cho phép ở thanh địa chỉ."}
          </p>
          <TouchButton variant="ghost" size="sm" disabled={busy} onClick={() => void inspectState()}>
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Kiểm tra lại</span>
          </TouchButton>
        </div>
      ) : null}

      {feedback ? (
        <p role="status" className={`rounded-subcard px-3.5 py-2 text-xs font-semibold ${feedback.type === "err" ? "bg-danger-soft text-danger-ink" : "bg-safe-soft text-safe-ink"}`}>
          {feedback.msg}
        </p>
      ) : null}
    </section>
  );
}
