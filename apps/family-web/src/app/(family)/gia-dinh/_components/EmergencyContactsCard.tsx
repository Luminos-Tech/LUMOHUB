"use client";

import { sanitizeTelHref } from "@lumohub/family-shared";
import React, { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Copy, MapPin, MoonStar, PhoneCall, ShieldAlert } from "lucide-react";
import type { HouseholdRead } from "@lumohub/family-shared";
import { TouchButton } from "@/components/ui/TouchButton";

interface EmergencyContactsCardProps {
  household: HouseholdRead | undefined;
  onOpenRulesSheet: () => void;
}

export function EmergencyContactsCard({
  household,
  onOpenRulesSheet,
}: EmergencyContactsCardProps) {
  const [copied, setCopied] = useState(false);
  const address = household?.address?.trim() || "";
  const neighborName = household?.neighbor_name?.trim() || "";
  const neighborPhone = household?.neighbor_phone?.trim() || "";
  const quietLabel = household
    ? household.quiet_hours_enabled
      ? `${household.quiet_start_time} – ${household.quiet_end_time} · Cảnh báo im lặng sau ${household.silence_threshold_hours}h`
      : `Giờ yên tĩnh đang tắt · Cảnh báo im lặng sau ${household.silence_threshold_hours}h`
    : "21:30 – 06:00 · Cảnh báo im lặng sau 12h";

  const handleCopyAddress = async () => {
    if (!address || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start gap-2.5">
        <span className="h-9 w-9 rounded-subcard bg-warn-soft text-warn-ink flex items-center justify-center shrink-0">
          <ShieldAlert aria-hidden="true" className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-ink">Hỗ trợ khẩn cấp &amp; Quy tắc nhà</h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Hiện nút gọi nhanh hàng xóm và địa chỉ ngay trên màn hình cảnh báo.
          </p>
        </div>
      </div>

      <div className="divide-y divide-border">
        <div className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <MapPin aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Địa chỉ nhà ba mẹ</p>
              <p className="text-xs sm:text-sm font-semibold text-ink break-words">
                {address || "Chưa lưu địa chỉ nhà"}
              </p>
            </div>
          </div>
          {address ? (
            <button
              type="button"
              onClick={() => void handleCopyAddress()}
              className="lumo-pressable min-h-[36px] shrink-0 inline-flex items-center gap-1 rounded-btn bg-bg-muted px-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-soft/75"
            >
              {copied ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
              <span>{copied ? "Đã chép" : "Chép"}</span>
            </button>
          ) : null}
        </div>

        <div className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <PhoneCall aria-hidden="true" className="h-4 w-4 text-warn-ink shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Hàng xóm hỗ trợ gần nhà</p>
              <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                {neighborName || neighborPhone
                  ? `${neighborName || "Hàng xóm"}${neighborPhone ? ` · ${neighborPhone}` : ""}`
                  : "Chưa lưu SĐT hàng xóm"}
              </p>
            </div>
          </div>
          {neighborPhone ? (
            <a
              href={sanitizeTelHref(neighborPhone)}
              className="lumo-pressable min-h-[36px] shrink-0 inline-flex items-center gap-1 rounded-btn bg-accent px-3 text-xs font-semibold text-on-accent hover:bg-accent-hover"
            >
              <PhoneCall aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Gọi</span>
            </a>
          ) : null}
        </div>

        <div className="py-3 first:pt-1 last:pb-1 flex items-start gap-2.5">
          <MoonStar aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Giờ yên tĩnh &amp; Im lặng</p>
            <p className="text-xs sm:text-sm font-semibold text-ink tabular-nums">{quietLabel}</p>
          </div>
        </div>
      </div>

      <TouchButton variant="secondary" size="sm" fullWidth onClick={onOpenRulesSheet}>
        Cập nhật quy tắc nhà &amp; hàng xóm
      </TouchButton>

      <div className="border-t border-border pt-1">
        <Link
          href="/tai-khoan"
          className="min-h-[40px] flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-ink-secondary hover:text-ink"
        >
          <span>Tài khoản cá nhân &amp; Giao diện Sáng / Tối</span>
          <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </Link>
      </div>
    </section>
  );
}
