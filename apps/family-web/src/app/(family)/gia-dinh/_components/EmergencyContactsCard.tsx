"use client";

import { sanitizeTelHref } from "@lumohub/family-shared";
import React, { useState } from "react";
import { Check, Copy, MapPin, MoonStar, PhoneCall, Settings, ShieldAlert } from "lucide-react";
import type { HouseholdRead } from "@lumohub/family-shared";
import { IconActionButton } from "@/components/ui/SettingsList";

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
      ? `${household.quiet_start_time} - ${household.quiet_end_time} · Im lặng > ${household.silence_threshold_hours}g`
      : `Đang tắt · Im lặng > ${household.silence_threshold_hours}g`
    : "21:30 - 06:00 · Im lặng > 12g";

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
    <section className="lumo-group p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert aria-hidden="true" className="h-4 w-4 text-warm-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink truncate">Liên hệ &amp; Quy tắc nhà</h2>
        </div>
        <IconActionButton label="Cài đặt quy tắc nhà" onClick={onOpenRulesSheet}>
          <Settings aria-hidden="true" className="h-4 w-4" />
        </IconActionButton>
      </div>

      <div className="divide-y divide-border border-t border-border">
        <div className="py-3 last:pb-0 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <MapPin aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0 mt-0.5" />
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
            <PhoneCall aria-hidden="true" className="h-4 w-4 text-warm-ink shrink-0 mt-0.5" />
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
          <MoonStar aria-hidden="true" className="h-4 w-4 text-plum-ink shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Giờ yên tĩnh</p>
            <p className="text-xs sm:text-sm font-semibold text-ink tabular-nums">{quietLabel}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

