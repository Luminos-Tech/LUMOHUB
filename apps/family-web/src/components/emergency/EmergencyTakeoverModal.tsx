"use client";

import { sanitizeTelHref } from "@lumohub/family-shared";
import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, MapPin, PhoneCall, ShieldAlert } from "lucide-react";
import { ActiveIncidentOverview, Resolution } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatTimeHHMM, incidentLabelVi } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { TouchButton } from "@/components/ui/TouchButton";
import { StatusBadge } from "@/components/ui/StatusBadge";

export function EmergencyTakeoverModal() {
  const overview = useFamilyStore((s) => s.overview);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const elders = useFamilyStore((s) => s.elders);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);

  const activeIncident = overview?.active_incident ?? null;
  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";
  const currentHousehold = households.find((h) => h.id === activeHouseholdId);

  const [resolvedResult, setResolvedResult] = useState<{
    incident: ActiveIncidentOverview;
    resolution: Resolution;
  } | null>(null);
  const [note, setNote] = useState("");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activeIncident?.id) return;
    setResolvedResult((previous) => previous?.incident.id === activeIncident.id ? previous : null);
    setErrorMsg(null);
    setCopiedAddr(false);
  }, [activeIncident?.id]);
  useEffect(() => {
    if (!resolvedResult) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setResolvedResult(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resolvedResult]);

  if (!activeIncident && !resolvedResult) return null;

  const elderPhones = elders.filter((e) => Boolean(e.phone?.trim()));
  const bandPhones = (overview?.bands ?? []).filter((b) => Boolean(b.elder_phone?.trim()));
  const neighborPhone = currentHousehold?.neighbor_phone?.trim() || "";
  const neighborName = currentHousehold?.neighbor_name?.trim() || "hàng xóm";
  const addressText = currentHousehold?.address?.trim() || "";

  const handleCopyAddress = async () => {
    if (!addressText || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(addressText);
      setCopiedAddr(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedAddr(false), 2500);
    } catch {
      // Ignore clipboard rejection
    }
  };

  const handleClaimCheck = async () => {
    if (!activeIncident) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiClient.claimCheckIncident(activeIncident.id);
      await refreshOverview();
    } catch (err) {
      if (err instanceof ApiError && err.code === "INCIDENT_ALREADY_CLAIMED") {
        setErrorMsg(err.message);
        await refreshOverview();
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : "Không thể nhận kiểm tra sự cố.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (resolution: Resolution) => {
    if (!activeIncident) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiClient.resolveIncident(activeIncident.id, {
        status: resolution,
        resolution_note: note.trim() ? note.trim() : null,
      });
      setResolvedResult({ incident: activeIncident, resolution });
      setNote("");
      await refreshOverview();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể cập nhật kết quả xử lý.");
    } finally {
      setSubmitting(false);
    }
  };

  const isStep3 = resolvedResult !== null && activeIncident === null;
  const isChecking = activeIncident?.status === "checking";

  return (
    <ModalPortal lockScroll>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="emergency-modal-title"
        className="fixed inset-0 z-[70] lumo-backdrop p-3 sm:p-4 flex items-center justify-center overscroll-contain"
      >
        <div className="lumo-modal-surface w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-card">
          <div className="overflow-y-auto overscroll-contain p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5">
            {isStep3 && resolvedResult ? (
          <>
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-full bg-safe-soft text-safe-ink flex items-center justify-center shrink-0">
                <CheckCircle2 aria-hidden="true" className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <StatusBadge
                  tone="safe"
                  label={resolvedResult.resolution === "resolved" ? "Đã xác nhận an toàn" : "Đã ghi nhận báo động giả"}
                />
                <h2 id="emergency-modal-title" className="text-xl font-bold text-ink">
                  Đã đóng cảnh báo và tắt còi trên LUMO Hub
                </h2>
                <p className="text-sm text-ink-secondary">
                  Sự cố {incidentLabelVi(resolvedResult.incident.incident_type).toLowerCase()} lúc{" "}
                  <span className="tabular-nums font-semibold">
                    {formatTimeHHMM(resolvedResult.incident.occurred_at, tz)}
                  </span>{" "}
                  đã được lưu vào nhật ký gia đình.
                </p>
              </div>
            </div>
            <TouchButton
              variant="primary"
              size="lg"
              fullWidth
              className="!min-h-[52px] !text-base"
              onClick={() => setResolvedResult(null)}
            >
              Quay lại màn hình Bình An
            </TouchButton>
          </>
        ) : activeIncident ? (
          <>
            <div
              className={
                isChecking
                  ? "rounded-subcard bg-warn-soft border border-warn/40 p-4 flex items-start gap-3"
                  : "rounded-subcard bg-danger-soft border border-danger/40 p-4 flex items-start gap-3"
              }
            >
              {isChecking ? (
                <AlertTriangle aria-hidden="true" className="h-6 w-6 text-warn-ink shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert aria-hidden="true" className="h-6 w-6 text-danger-ink shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5">
                <StatusBadge
                  tone={isChecking ? "warn" : "danger"}
                  pulse={!isChecking}
                  label={isChecking ? "Đang kiểm tra" : "Cần kiểm tra ngay"}
                />
                <h2 id="emergency-modal-title" className="text-xl font-bold text-ink">
                  {incidentLabelVi(activeIncident.incident_type)}
                </h2>
                <p className="text-sm text-ink-secondary">
                  Ghi nhận lúc{" "}
                  <span className="tabular-nums font-semibold text-ink">
                    {formatTimeHHMM(activeIncident.occurred_at, tz)}
                  </span>
                  {isChecking && activeIncident.checking_by_name
                    ? ` · ${activeIncident.checking_by_name} đang gọi kiểm tra`
                    : ""}
                </p>
              </div>
            </div>

            {addressText ? (
              <div className="lumo-subcard px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm font-semibold text-ink leading-snug">{addressText}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAddress()}
                  className="lumo-pressable min-h-[36px] shrink-0 inline-flex items-center gap-1 rounded-btn border border-border bg-surface px-2.5 text-xs font-semibold text-accent-ink hover:bg-bg-muted"
                >
                  {copiedAddr ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
                  <span>{copiedAddr ? "Đã chép" : "Chép"}</span>
                </button>
              </div>
            ) : null}

            {errorMsg ? (
              <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger-ink">
                {errorMsg}
              </p>
            ) : null}

            {elderPhones.length > 0 || bandPhones.length > 0 || neighborPhone ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-ink-secondary">Gọi nhanh kiểm tra tình hình:</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {elderPhones.map((el) => (
                    <a
                      key={`elder-${el.id}`}
                      href={sanitizeTelHref(el.phone)}
                      className="lumo-pressable min-h-[50px] inline-flex items-center justify-center gap-2 rounded-btn border border-accent bg-accent-soft px-4 py-2.5 text-sm sm:text-base font-bold text-accent-ink hover:bg-bg-muted"
                    >
                      <PhoneCall aria-hidden="true" className="h-5 w-5" />
                      <span>Gọi {el.display_name}</span>
                    </a>
                  ))}
                  {elderPhones.length === 0 &&
                    bandPhones.map((b) => (
                      <a
                        key={`band-${b.id}`}
                        href={sanitizeTelHref(b.elder_phone)}
                        className="lumo-pressable min-h-[50px] inline-flex items-center justify-center gap-2 rounded-btn border border-accent bg-accent-soft px-4 py-2.5 text-sm sm:text-base font-bold text-accent-ink hover:bg-bg-muted"
                      >
                        <PhoneCall aria-hidden="true" className="h-5 w-5" />
                        <span>Gọi {b.elder_name}</span>
                      </a>
                    ))}
                  {neighborPhone ? (
                    <a
                      href={sanitizeTelHref(neighborPhone)}
                      className="lumo-pressable min-h-[50px] inline-flex items-center justify-center gap-2 rounded-btn border border-warn/40 bg-warn-soft px-4 py-2.5 text-sm sm:text-base font-bold text-warn-ink hover:opacity-90"
                    >
                      <PhoneCall aria-hidden="true" className="h-5 w-5" />
                      <span>Gọi {neighborName}</span>
                    </a>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">
                Mẹo: bạn có thể thêm số điện thoại ba mẹ và hàng xóm trong mục Gia đình để hiện nút gọi nhanh tại đây.
              </p>
            )}

            {!isChecking ? (
              <TouchButton
                variant="danger"
                size="lg"
                fullWidth
                className="!min-h-[52px] !text-base"
                loading={submitting}
                onClick={() => void handleClaimCheck()}
              >
                Tôi đang gọi kiểm tra
              </TouchButton>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="incident-resolution-note" className="block text-sm font-semibold text-ink mb-1.5">
                    Ghi chú tình hình cho cả nhà (không bắt buộc)
                  </label>
                  <textarea
                    id="incident-resolution-note"
                    rows={2}
                    maxLength={300}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ví dụ: Ba đã nghe máy, đang nghỉ ngơi bình thường."
                    className="w-full rounded-subcard border border-border bg-surface px-3.5 py-2.5 text-base sm:text-sm text-ink"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TouchButton variant="safe" size="lg" fullWidth className="!min-h-[52px] !text-base" loading={submitting} onClick={() => void handleResolve("resolved")}>
                    Xác nhận đã an toàn
                  </TouchButton>
                  <TouchButton variant="secondary" size="lg" fullWidth className="!min-h-[52px] !text-base" loading={submitting} onClick={() => void handleResolve("false_alarm")}>
                    Báo động giả
                  </TouchButton>
                </div>
              </div>
            )}
          </>
        ) : null}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
