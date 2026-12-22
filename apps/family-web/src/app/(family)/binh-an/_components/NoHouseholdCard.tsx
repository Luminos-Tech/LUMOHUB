"use client";

import React, { useState } from "react";
import { Home } from "lucide-react";
import {
  HouseholdCreateSchema,
  JoinInviteRequestSchema,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/stores/family-store";
import { TouchButton } from "@/components/ui/TouchButton";

export function NoHouseholdCard() {
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("Nhà Ba Mẹ");
  const [inviteCode, setInviteCode] = useState("");
  const [relationship, setRelationship] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = HouseholdCreateSchema.safeParse({
      name,
      timezone: "Asia/Ho_Chi_Minh",
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Tên hộ gia đình chưa hợp lệ.");
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.createHousehold(parsed.data);
      await bootstrap();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Chưa tạo được ngôi nhà mới."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = JoinInviteRequestSchema.safeParse({
      invite_code: inviteCode,
      relationship_label: relationship.trim() || undefined,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Mã mời gồm 6 chữ số.");
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.joinHousehold(parsed.data);
      await bootstrap();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Mã mời không đúng hoặc đã hết hạn."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="lumo-card p-6 sm:p-8 space-y-5">
      <div className="flex items-start gap-3">
        <div className="h-12 w-12 rounded-full bg-accent-soft text-accent flex items-center justify-center shrink-0">
          <Home aria-hidden="true" className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-ink">Chưa có ngôi nhà nào được liên kết</h1>
          <p className="text-sm text-ink-secondary">
            Tạo ngôi nhà mới để ghép nối LUMO Hub hoặc nhập mã mời 6 số từ anh chị em trong gia đình.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-subcard bg-bg-muted p-1">
        <button
          type="button"
          onClick={() => {
            setTab("create");
            setErrorMsg(null);
          }}
          className={
            tab === "create"
              ? "min-h-[44px] rounded-btn bg-surface text-ink font-semibold text-sm shadow-lumo-card"
              : "min-h-[44px] rounded-btn text-ink-secondary font-semibold text-sm"
          }
        >
          Tạo ngôi nhà mới
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("join");
            setErrorMsg(null);
          }}
          className={
            tab === "join"
              ? "min-h-[44px] rounded-btn bg-surface text-ink font-semibold text-sm shadow-lumo-card"
              : "min-h-[44px] rounded-btn text-ink-secondary font-semibold text-sm"
          }
        >
          Tham gia bằng mã mời
        </button>
      </div>

      {tab === "create" ? (
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="hh-create-name" className="block text-sm font-semibold text-ink">
              Tên ngôi nhà
            </label>
            <input
              id="hh-create-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
            />
          </div>
          {errorMsg ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {errorMsg}
            </p>
          ) : null}
          <TouchButton type="submit" size="lg" fullWidth loading={submitting}>
            Bắt đầu thiết lập ngôi nhà
          </TouchButton>
        </form>
      ) : (
        <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="hh-join-code" className="block text-sm font-semibold text-ink">
              Mã mời 6 chữ số
            </label>
            <input
              id="hh-join-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, ""))}
              placeholder="Ví dụ: 123456"
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3.5 py-2.5 text-base tabular-nums text-ink"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="hh-join-rel" className="block text-sm font-semibold text-ink">
              Vai trò trong nhà (không bắt buộc)
            </label>
            <input
              id="hh-join-rel"
              type="text"
              maxLength={60}
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="Ví dụ: Con gái út"
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
            />
          </div>
          {errorMsg ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {errorMsg}
            </p>
          ) : null}
          <TouchButton type="submit" size="lg" fullWidth loading={submitting}>
            Tham gia ngôi nhà
          </TouchButton>
        </form>
      )}
    </section>
  );
}
