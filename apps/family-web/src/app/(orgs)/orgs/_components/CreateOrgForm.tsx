"use client";

import React, { useState } from "react";
import { OrganizationCreateSchema, type OrgType } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";
import { ORG_TYPE_LABELS } from "@/app/(orgs)/orgs/_components/org-labels";

interface CreateOrgFormProps {
  onClose: () => void;
  onCreated: (orgId: number) => void;
}

function toSlugSuggestion(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function CreateOrgForm({ onClose, onCreated }: CreateOrgFormProps) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [orgType, setOrgType] = useState<OrgType>("nursing_home");
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");
  const [iosCritical, setIosCritical] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = OrganizationCreateSchema.safeParse({
      name,
      slug,
      org_type: orgType,
      contact_phone: contactPhone.trim() || null,
      address: address.trim() || null,
      timezone: "Asia/Ho_Chi_Minh",
      ios_critical_alerts_enabled: iosCritical,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Thông tin tổ chức chưa hợp lệ.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiClient.createOrg(parsed.data);
      onCreated(created.id);
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Không thể tạo tổ chức mới lúc này."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleCreate(e)} className="lumo-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">Khởi tạo tổ chức chăm sóc B2B</h2>
        <TouchButton variant="ghost" onClick={onClose}>
          Đóng
        </TouchButton>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="org-name" className="block text-sm font-semibold text-ink mb-1">
            Tên tổ chức
          </label>
          <input
            id="org-name"
            type="text"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(toSlugSuggestion(e.target.value));
            }}
            placeholder="Viện dưỡng lão An Bình"
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="org-slug" className="block text-sm font-semibold text-ink mb-1">
            Mã định danh (slug)
          </label>
          <input
            id="org-slug"
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
            placeholder="vien-duong-lao-an-binh"
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm font-mono text-ink"
          />
        </div>
        <div>
          <label htmlFor="org-type" className="block text-sm font-semibold text-ink mb-1">
            Loại hình tổ chức
          </label>
          <select
            id="org-type"
            value={orgType}
            onChange={(e) => setOrgType(e.target.value as OrgType)}
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
          >
            {Object.entries(ORG_TYPE_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="org-phone" className="block text-sm font-semibold text-ink mb-1">
            Số điện thoại trực ban
          </label>
          <input
            id="org-phone"
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="02838001122"
            className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="org-addr" className="block text-sm font-semibold text-ink mb-1">
            Địa chỉ cơ sở
          </label>
          <input
            id="org-addr"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Số 12, Phường ..., Quận ..., TP.HCM"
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
        <span>Cho phép iOS Critical Alerts cho nhân sự trực ca (khi được cấp quyền)</span>
      </label>
      {formError ? (
        <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger">
          {formError}
        </p>
      ) : null}
      <div className="flex justify-end">
        <TouchButton type="submit" loading={submitting}>
          Lưu & mở bảng điều khiển
        </TouchButton>
      </div>
    </form>
  );
}
