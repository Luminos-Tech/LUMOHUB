"use client";

import React, { useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { Copy, QrCode, UserPlus } from "lucide-react";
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
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleCreateInvite = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.createInvite(householdId);
      setInviteCode(res.invite_code);
      const image = await QRCode.toDataURL(res.invite_code, {
        margin: 1,
        width: 148,
      });
      setInviteQr(image);
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới tạo được mã mời." });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = JoinInviteRequestSchema.safeParse({ invite_code: joinCode });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: "Mã mời gồm đúng 6 chữ số." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.joinHousehold(parsed.data);
      setJoinCode("");
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã tham gia ngôi nhà mới." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Mã mời không hợp lệ hoặc đã hết hạn." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-bold text-ink">Mời anh chị em vào cùng ngôi nhà</h3>
          <p className="text-sm text-ink-secondary">Mã mời 6 số có hiệu lực trong 15 phút.</p>
        </div>

        <TouchButton variant="primary" fullWidth loading={busy} onClick={() => void handleCreateInvite()}>
          <QrCode aria-hidden="true" className="h-4 w-4" />
          <span>Tạo mã mời 6 số / QR</span>
        </TouchButton>

        {inviteCode ? (
          <div className="lumo-subcard p-4 flex flex-wrap items-center gap-4">
            {inviteQr ? (
              <Image
                alt="Mã QR mời gia đình"
                src={inviteQr}
                width={148}
                height={148}
                unoptimized
                className="rounded-btn bg-surface p-2 border border-border"
              />
            ) : null}
            <div className="space-y-2">
              <p className="text-2xl font-bold text-accent-ink tracking-widest tabular-nums">{inviteCode}</p>
              <TouchButton
                variant="secondary"
                onClick={() => void navigator.clipboard?.writeText(inviteCode)}
              >
                <Copy aria-hidden="true" className="h-4 w-4" />
                <span>Sao chép mã</span>
              </TouchButton>
            </div>
          </div>
        ) : null}
      </div>

      <form onSubmit={(e) => void handleJoin(e)} className="pt-4 border-t border-border space-y-3">
        <p className="text-sm font-bold text-ink">Hoặc nhập mã mời để tham gia nhà khác</p>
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
            className="flex-1 min-w-[180px] min-h-[44px] rounded-subcard border border-border bg-surface px-3.5 text-base tabular-nums text-ink"
          />
          <TouchButton type="submit" variant="secondary" disabled={busy}>
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            <span>Tham gia</span>
          </TouchButton>
        </div>
      </form>

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe-ink" : "text-sm font-semibold text-danger-ink"}>
          {feedback.msg}
        </p>
      ) : null}
    </div>
  );
}
