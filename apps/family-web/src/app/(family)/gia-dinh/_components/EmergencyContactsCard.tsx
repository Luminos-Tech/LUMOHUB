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
      ? `${household.quiet_start_time} – ${household.quiet_end_time} · Im lặng > ${household.silence_threshold_hours}g`
      : `Đang tắt · Im lặng > ${household.silence_threshold_hours}g`
    : "21:30 – 06:00 · Im lặng > 12g";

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
    <section className="pt-4 border-t border-border lg:pt-0 lg:border-t-0 space-y-3.5">
      <div className="flex items-center gap-2.5">
        <span className="h-9 w-9 rounded-full bg-warm-soft text-warm-ink flex items-center justify-center shrink-0">
          <ShieldAlert aria-hidden="true" className="h-4 w-4" />
        </span>
        <h2 className="text-[15px] sm:text-base font-bold text-ink">Liên hệ &amp; Quy tắc nhà</h2>
      </div>

      <div className="divide-y divide-border">
        <div className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-full bg-accent-soft text-accent-ink flex items-center justify-center shrink-0 mt-0.5">
              <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Địa chỉ nhà ba mẹ</p>
              <p className="text-xs sm:text-sm font-semibold text-ink break-words">
                {address || "Chưa có địa chỉ"}
              </p>
            </div>
          </div>
          {address ? (
            <button
              type="button"
              onClick={() => void handleCopyAddress()}
              className="lumo-pressable min-h-[36px] shrink-0 inline-flex items-center gap-1 rounded-full bg-bg-muted px-3 text-xs font-semibold text-accent-ink hover:bg-accent-soft/75"
            >
              {copied ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
              <span>{copied ? "Đã chép" : "Chép"}</span>
            </button>
          ) : null}
        </div>

        <div className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-full bg-warm-soft text-warm-ink flex items-center justify-center shrink-0 mt-0.5">
              <PhoneCall aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Hàng xóm gần nhà</p>
              <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                {neighborName || neighborPhone
                  ? `${neighborName || "Hàng xóm"}${neighborPhone ? ` · ${neighborPhone}` : ""}`
                  : "Chưa có liên hệ"}
              </p>
            </div>
          </div>
          {neighborPhone ? (
            <a
              href={sanitizeTelHref(neighborPhone)}
              className="lumo-pressable min-h-[36px] shrink-0 inline-flex items-center gap-1 rounded-full bg-warm-pop px-3.5 text-xs font-bold text-warm-pop-ink hover:opacity-95"
            >
              <PhoneCall aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Gọi</span>
            </a>
          ) : null}
        </div>

        <div className="py-3 first:pt-1 last:pb-1 flex items-start gap-2.5">
          <span className="h-7 w-7 rounded-full bg-plum-soft text-plum-ink flex items-center justify-center shrink-0 mt-0.5">
            <MoonStar aria-hidden="true" className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Giờ yên tĩnh</p>
            <p className="text-xs sm:text-sm font-semibold text-ink tabular-nums">{quietLabel}</p>
          </div>
        </div>
      </div>

      <TouchButton variant="secondary" size="sm" fullWidth onClick={onOpenRulesSheet}>
        Cập nhật quy tắc nhà
      </TouchButton>

      <div className="border-t border-border pt-1">
        <Link
          href="/tai-khoan"
          className="min-h-[40px] flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-ink-secondary hover:text-ink"
        >
          <span>Tài khoản &amp; Giao diện</span>
          <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </Link>
      </div>
    </section>
  );
}
