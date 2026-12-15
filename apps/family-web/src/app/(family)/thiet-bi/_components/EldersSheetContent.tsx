"use client";

import React, { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  ElderCreateSchema,
  ElderPatchSchema,
  formatBirthDateVi,
  type ElderRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { mobilityGroupLabelVi } from "@/lib/format";
import { TouchButton } from "@/components/ui/TouchButton";
import { ElderFormFields, type MobilityGroup } from "@/app/(family)/thiet-bi/_components/ElderFormFields";

interface EldersSheetContentProps {
  householdId: number;
  elders: ElderRead[];
  onChanged: () => Promise<void>;
}

export function EldersSheetContent({
  householdId,
  elders,
  onChanged,
}: EldersSheetContentProps) {
  const [elderName, setElderName] = useState("");
  const [elderPhone, setElderPhone] = useState("");
  const [elderBirthDate, setElderBirthDate] = useState("");
  const [mobility, setMobility] = useState<MobilityGroup>("independent");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editBirthDate, setEditBirthDate] = useState("");
  const [editMobility, setEditMobility] = useState<MobilityGroup>("independent");

  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAddElder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = ElderCreateSchema.safeParse({
      display_name: elderName,
      phone: elderPhone.trim() || null,
      birth_date: elderBirthDate.trim() || null,
      mobility_group: mobility,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin ba mẹ chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.createElder(householdId, parsed.data);
      setElderName("");
      setElderPhone("");
      setElderBirthDate("");
      setMobility("independent");
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới thêm được hồ sơ.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (el: ElderRead) => {
    setConfirmId(null);
    setEditingId(el.id);
    setEditName(el.display_name);
    setEditPhone(el.phone ?? "");
    setEditBirthDate(el.birth_date ?? "");
    setEditMobility(el.mobility_group ?? "independent");
  };

  const handleSaveEdit = async (elderId: number) => {
    setErrorMsg(null);
    const parsed = ElderPatchSchema.safeParse({
      display_name: editName.trim(),
      phone: editPhone.trim() || null,
      birth_date: editBirthDate.trim() || null,
      mobility_group: editMobility,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchElder(elderId, parsed.data);
      setEditingId(null);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới sửa được hồ sơ.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (elderId: number) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.deleteElder(elderId);
      setConfirmId(null);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới xóa được hồ sơ.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="divide-y divide-border">
      {elders.length > 0 ? (
        <ul className="divide-y divide-border pb-3.5">
          {elders.map((el) => (
            <li key={el.id} className="py-3 first:pt-0 last:pb-0 space-y-2.5 text-sm">
              {editingId === el.id ? (
                <div className="space-y-2.5">
                  <ElderFormFields
                    idPrefix={`edit-${el.id}`}
                    name={editName}
                    phone={editPhone}
                    birthDate={editBirthDate}
                    mobility={editMobility}
                    onChangeName={setEditName}
                    onChangePhone={setEditPhone}
                    onChangeBirthDate={setEditBirthDate}
                    onChangeMobility={setEditMobility}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <TouchButton size="sm" variant="ghost" onClick={() => setEditingId(null)}>Hủy</TouchButton>
                    <TouchButton size="sm" loading={busy} onClick={() => void handleSaveEdit(el.id)}>Lưu</TouchButton>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {el.display_name} ·{" "}
                      <span className="tabular-nums text-ink-secondary">{el.phone || "Chưa có SĐT"}</span>
                    </p>
                    <p className="text-xs text-ink-muted">
                      {mobilityGroupLabelVi(el.mobility_group ?? "independent")}
                      {el.birth_date ? ` · Sinh nhật ${formatBirthDateVi(el.birth_date)}` : ""}
                    </p>
                  </div>
                  {confirmId === el.id ? (
                    <div className="flex items-center gap-2">
                      <TouchButton size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Hủy</TouchButton>
                      <TouchButton size="sm" variant="danger" loading={busy} onClick={() => void handleDelete(el.id)}>
                        Xóa
                      </TouchButton>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Sửa hồ sơ ${el.display_name}`}
                        disabled={busy}
                        onClick={() => startEdit(el)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-full text-accent-ink hover:bg-bg-muted"
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa hồ sơ ${el.display_name}`}
                        disabled={busy}
                        onClick={() => setConfirmId(el.id)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-full text-danger-ink hover:bg-danger-soft"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pb-3.5 text-sm text-ink-secondary">
          Chưa có hồ sơ ba mẹ nào trong ngôi nhà này.
        </p>
      )}

      <form onSubmit={(e) => void handleAddElder(e)} className="pt-3.5 space-y-3">
        <p className="text-sm font-bold text-ink">Thêm Ba / Mẹ</p>
        <ElderFormFields
          idPrefix="sheet-elder"
          name={elderName}
          phone={elderPhone}
          birthDate={elderBirthDate}
          mobility={mobility}
          nameRequired
          onChangeName={setElderName}
          onChangePhone={setElderPhone}
          onChangeBirthDate={setElderBirthDate}
          onChangeMobility={setMobility}
        />
        <div className="flex justify-end">
          <TouchButton size="sm" type="submit" loading={busy}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            <span>Thêm</span>
          </TouchButton>
        </div>
      </form>

      {errorMsg ? (
        <div className="pt-3">
          <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-danger-ink">
            {errorMsg}
          </p>
        </div>
      ) : null}
    </div>
  );
}
