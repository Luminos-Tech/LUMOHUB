"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { Check, Copy, QrCode, UserPlus } from "lucide-react";
import { JoinInviteRequestSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";

interface InviteShareSheetContentProps {
  householdId: number;
  onChanged: () => Promise<void>;
}

export function InviteShareSheetContent({
  householdId,
  onChanged,
}: InviteShareSheetContentProps) {
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteQr, setInviteQr] = useState<string>("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopyCode = () => {
    if (!inviteCode) return;
    void navigator.clipboard?.writeText(inviteCode);
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateInvite = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.createInvite(householdId);
      setInviteCode(res.invite_code);
      const image = await QRCode.toDataURL(res.invite_code, {
        margin: 1,
        width: 148,
      });
      setInviteQr(image);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới tạo được mã mời.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = JoinInviteRequestSchema.safeParse({ invite_code: joinCode });
    if (!parsed.success) {
      setErrorMsg("Mã mời gồm đúng 6 chữ số.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.joinHousehold(parsed.data);
      setJoinCode("");
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Mã mời không hợp lệ hoặc đã hết hạn.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-bg-muted/55 p-3.5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-ink">Mã mời gia đình</h3>
          <p className="text-xs text-ink-secondary">Hiệu lực 15 phút.</p>
        </div>

        <TouchButton variant="primary" fullWidth loading={busy} onClick={() => void handleCreateInvite()}>
          <QrCode aria-hidden="true" className="h-4 w-4" />
          <span>Tạo mã mời</span>
        </TouchButton>

        {inviteCode ? (
          <div className="rounded-xl bg-surface border border-border p-3.5 flex flex-wrap items-center gap-4">
            {inviteQr ? (
              <Image
                alt="Mã QR mời gia đình"
                src={inviteQr}
                width={148}
                height={148}
                unoptimized
                className="rounded-xl bg-surface p-1.5 border border-border"
              />
            ) : null}
            <div className="space-y-2">
              <p className="text-2xl font-bold text-accent-ink tracking-widest tabular-nums">{inviteCode}</p>
              <TouchButton
                variant="secondary"
                size="sm"
                onClick={handleCopyCode}
              >
                {copied ? (
                  <Check aria-hidden="true" className="h-4 w-4 text-safe-ink" />
                ) : (
                  <Copy aria-hidden="true" className="h-4 w-4" />
                )}
                <span>{copied ? "Đã chép" : "Sao chép mã"}</span>
              </TouchButton>
            </div>
          </div>
        ) : null}
      </div>

      <form onSubmit={(e) => void handleJoin(e)} className="rounded-2xl bg-bg-muted/55 p-3.5 space-y-2.5">
        <p className="text-sm font-bold text-ink">Tham gia nhà khác</p>
        <div className="flex flex-wrap gap-2">
          <label htmlFor="sheet-join-invite" className="sr-only">Nhập mã mời 6 số</label>
          <input
            id="sheet-join-invite"
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ""))}
            placeholder="Mã 6 chữ số (VD: 123456)"
            className="flex-1 min-w-[160px] min-h-[42px] rounded-xl border border-border bg-surface px-3.5 text-sm tabular-nums text-ink"
          />
          <TouchButton type="submit" variant="secondary" disabled={busy}>
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            <span>Tham gia</span>
          </TouchButton>
        </div>
      </form>

      {errorMsg ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2 text-xs sm:text-sm font-semibold text-danger-ink">
          {errorMsg}
        </p>
      ) : null}
    </div>
  );
}
