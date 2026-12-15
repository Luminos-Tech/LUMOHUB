"use client";

import React from "react";
import { formatLocalDateIso } from "@lumohub/family-shared";

export type MobilityGroup = "independent" | "rehab" | "assisted";

export const MOBILITY_OPTIONS: readonly { value: MobilityGroup; label: string }[] = [
  { value: "independent", label: "Tự đi lại vững" },
  { value: "rehab", label: "Đang phục hồi vận động" },
  { value: "assisted", label: "Cần hỗ trợ đi lại" },
];

interface ElderFormFieldsProps {
  idPrefix: string;
  name: string;
  phone: string;
  birthDate: string;
  mobility: MobilityGroup;
  nameRequired?: boolean;
  onChangeName: (v: string) => void;
  onChangePhone: (v: string) => void;
  onChangeBirthDate: (v: string) => void;
  onChangeMobility: (v: MobilityGroup) => void;
}

export function ElderFormFields({
  idPrefix,
  name,
  phone,
  birthDate,
  mobility,
  nameRequired = false,
  onChangeName,
  onChangePhone,
  onChangeBirthDate,
  onChangeMobility,
}: ElderFormFieldsProps) {
  const todayIso = formatLocalDateIso(new Date(), "Asia/Ho_Chi_Minh");

  return (
    <div className="space-y-2.5">
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-name`} className="sr-only">Tên ba hoặc mẹ</label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            required={nameRequired}
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder="Tên gọi (VD: Ba, Mẹ)"
            className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-phone`} className="sr-only">Số điện thoại</label>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            value={phone}
            onChange={(e) => onChangePhone(e.target.value)}
            placeholder="SĐT (VD: 0901234567)"
            className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm tabular-nums text-ink"
          />
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-bdate`} className="text-[11px] font-semibold text-ink-muted">
            Ngày sinh
          </label>
          <input
            id={`${idPrefix}-bdate`}
            type="date"
            min="1900-01-01"
            max={todayIso}
            value={birthDate}
            onChange={(e) => onChangeBirthDate(e.target.value)}
            className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${idPrefix}-mob`} className="text-[11px] font-semibold text-ink-muted">
            Vận động
          </label>
          <select
            id={`${idPrefix}-mob`}
            value={mobility}
            onChange={(e) => onChangeMobility(e.target.value as MobilityGroup)}
            className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm font-semibold text-ink"
          >
            {MOBILITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
