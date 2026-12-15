"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Save } from "lucide-react";
import {
  OrganizationPatchSchema,
  type OrgType,
  type OrganizationRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";
import { ORG_TYPE_LABELS } from "@/app/(orgs)/orgs/_components/org-labels";

interface OrgSettingsCardProps {
  org: OrganizationRead;
  onChanged: () => Promise<void>;
  onError: (msg: string | null) => void;
}

export function OrgSettingsCard({ org, onChanged, onError }: OrgSettingsCardProps) {
  const [orgName, setOrgName] = useState(org.name);
  const [orgType, setOrgType] = useState<OrgType>(org.org_type);
  const [phone, setPhone] = useState(org.contact_phone ?? "");
  const [address, setAddress] = useState(org.address ?? "");
  const [iosCritical, setIosCritical] = useState(org.ios_critical_alerts_enabled);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
  }, []);

  useEffect(() => {
    setOrgName(org.name);
    setOrgType(org.org_type);
    setPhone(org.contact_phone ?? "");
    setAddress(org.address ?? "");
    setIosCritical(org.ios_critical_alerts_enabled);
  }, [org]);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    const parsed = OrganizationPatchSchema.safeParse({
      name: orgName,
      org_type: orgType,
      contact_phone: phone.trim() || null,
      address: address.trim() || null,
      ios_critical_alerts_enabled: iosCritical,
    });
    if (!parsed.success) {
      onError(parsed.error.issues[0]?.message ?? "Thông số tổ chức chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchOrg(org.id, parsed.data);
      await onChanged();
      setSaved(true);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Chưa thể lưu thay đổi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSaveOrg(e)} className="lumo-card p-5 space-y-3">
      <h2 className="text-base font-bold text-ink">Cấu hình cơ sở</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="edit-org-name" className="block text-sm font-semibold text-ink mb-1">
            Tên tổ chức
          </label>
          <input
            id="edit-org-name"
            type="text"
            required
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="edit-org-type" className="block text-sm font-semibold text-ink mb-1">
            Loại hình
          </label>
          <select
            id="edit-org-type"
            value={orgType}
            onChange={(e) => setOrgType(e.target.value as OrgType)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          >
            {Object.entries(ORG_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-org-phone" className="block text-sm font-semibold text-ink mb-1">
            Số điện thoại trực ban
          </label>
          <input
            id="edit-org-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div>
          <label htmlFor="edit-org-addr" className="block text-sm font-semibold text-ink mb-1">
            Địa chỉ
          </label>
          <input
            id="edit-org-addr"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          />
        </div>
      </div>
      <label className="inline-flex items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={iosCritical}
          onChange={(e) => setIosCritical(e.target.checked)}
          className="h-4 w-4 rounded border-border"
        />
        <span>Cho phép iOS Critical Alerts cho nhân sự cơ sở</span>
      </label>
      <div className="flex justify-end">
        <TouchButton type="submit" loading={busy}>
          {saved ? (
            <Check aria-hidden="true" className="h-4 w-4 text-safe-ink" />
          ) : (
            <Save aria-hidden="true" className="h-4 w-4" />
          )}
          <span>{saved ? "Đã lưu" : "Lưu cấu hình"}</span>
        </TouchButton>
      </div>
    </form>
  );
}
