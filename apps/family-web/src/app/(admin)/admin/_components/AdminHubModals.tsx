"use client";

import React, { useEffect, useState } from "react";
import { UploadCloud, Unlink, X } from "lucide-react";
import {
  type AdminHubRead,
  AdminOtaDispatchRequestSchema,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { TouchButton } from "@/components/ui/TouchButton";

interface AdminHubModalsProps {
  unclaimTarget: AdminHubRead | null;
  otaTarget: AdminHubRead | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
}

export function AdminHubModals({
  unclaimTarget,
  otaTarget,
  onClose,
  onSuccess,
}: AdminHubModalsProps) {
  const [url, setUrl] = useState("https://");
  const [version, setVersion] = useState("");
  const [sha256, setSha256] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    if (!unclaimTarget && !otaTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unclaimTarget, otaTarget, onClose]);

  if (!unclaimTarget && !otaTarget) return null;

  const handleConfirmUnclaim = async () => {
    if (!unclaimTarget) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.forceUnclaimHub(unclaimTarget.id);
      await onSuccess(
        `Đã ngắt ghép nối cưỡng bức Hub ${unclaimTarget.serial_code} khỏi hộ #${res.previous_household_id}.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa thực hiện được lệnh unclaim.");
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchOta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otaTarget) return;
    setErrorMsg(null);
    const parsed = AdminOtaDispatchRequestSchema.safeParse({
      url,
      version,
      sha256: sha256.trim().toLowerCase(),
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông số gói OTA chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.dispatchHubOta(otaTarget.id, parsed.data);
      setUrl("https://");
      setVersion("");
      setSha256("");
      await onSuccess(`Đã gửi lệnh OTA v${res.version} tới Hub ${otaTarget.serial_code}.`);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể phát lệnh OTA.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal lockScroll>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-[60] lumo-backdrop p-3 sm:p-4 flex items-center justify-center overscroll-contain"
      >
        <div className="lumo-card w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden bg-surface">
          <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-border bg-surface shrink-0">
            <h2 className="text-base sm:text-lg font-bold text-ink truncate">
              {unclaimTarget
                ? `Xác nhận ngắt ghép nối Hub ${unclaimTarget.serial_code}`
                : `Phát lệnh OTA cho Hub ${otaTarget?.serial_code ?? ""}`}
            </h2>
            <button
              type="button"
              aria-label="Đóng hộp thoại"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-btn text-ink-secondary hover:bg-bg-muted shrink-0"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          <div className="overflow-y-auto overscroll-contain px-5 py-4 space-y-4">

        {unclaimTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-secondary">
              Thao tác này sẽ gỡ Hub {unclaimTarget.serial_code} khỏi hộ #{unclaimTarget.household_id}, xóa bộ nhớ hội thoại tạm thời của thiết bị và ghi nhật ký ADMIN_HUB_FORCE_UNCLAIMED.
            </p>
            {errorMsg ? (
              <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger">
                {errorMsg}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <TouchButton variant="secondary" disabled={busy} onClick={onClose}>
                Hủy
              </TouchButton>
              <TouchButton variant="danger" loading={busy} onClick={() => void handleConfirmUnclaim()}>
                <Unlink aria-hidden="true" className="h-4 w-4" />
                <span>Xác nhận ngắt ghép nối</span>
              </TouchButton>
            </div>
          </div>
        ) : otaTarget ? (
          <form onSubmit={(e) => void handleDispatchOta(e)} className="space-y-3">
            <p className="text-sm text-ink-secondary">
              Firmware hiện tại: <span className="font-semibold tabular-nums">{otaTarget.firmware_version || "Chưa báo cáo"}</span>. Yêu cầu URL HTTPS, semver cao hơn bản hiện tại và SHA-256 đủ 64 ký tự hex.
            </p>

            <div>
              <label htmlFor="ota-url" className="block text-sm font-semibold text-ink mb-1">
                URL Firmware (HTTPS)
              </label>
              <input
                id="ota-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://ota.example.com/fw/lumo-hub-2.2.0.bin"
                className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
              />
            </div>

            <div>
              <label htmlFor="ota-version" className="block text-sm font-semibold text-ink mb-1">
                Phiên bản mục tiêu (semver)
              </label>
              <input
                id="ota-version"
                type="text"
                required
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="2.2.0"
                className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm tabular-nums text-ink"
              />
            </div>

            <div>
              <label htmlFor="ota-sha" className="block text-sm font-semibold text-ink mb-1">
                Mã kiểm tra SHA-256 (64 hex)
              </label>
              <input
                id="ota-sha"
                type="text"
                required
                maxLength={64}
                value={sha256}
                onChange={(e) => setSha256(e.target.value)}
                placeholder="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
                className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm font-mono text-ink"
              />
            </div>

            {errorMsg ? (
              <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <TouchButton variant="secondary" disabled={busy} onClick={onClose}>
                Hủy
              </TouchButton>
              <TouchButton type="submit" loading={busy}>
                <UploadCloud aria-hidden="true" className="h-4 w-4" />
                <span>Gửi lệnh OTA</span>
              </TouchButton>
            </div>
          </form>
        ) : null}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
