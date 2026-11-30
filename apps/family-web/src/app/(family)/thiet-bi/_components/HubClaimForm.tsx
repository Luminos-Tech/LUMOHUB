"use client";

import React, { useState } from "react";
import { Cpu } from "lucide-react";
import { HubClaimRequestSchema, parseHubQrPayload } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";

interface HubClaimFormProps {
  householdId: number;
  onClaimed: () => Promise<void>;
  onFeedback: (msg: { type: "ok" | "err"; msg: string } | null) => void;
}

export function HubClaimForm({
  householdId,
  onClaimed,
  onFeedback,
}: HubClaimFormProps) {
  const [qrInput, setQrInput] = useState("");
  const [serialCode, setSerialCode] = useState("");
  const [claimPin, setClaimPin] = useState("");
  const [busy, setBusy] = useState(false);

  const handleQrChange = (val: string) => {
    setQrInput(val);
    const parsed = parseHubQrPayload(val);
    if (parsed) {
      setSerialCode(parsed.serial_code);
      setClaimPin(parsed.claim_pin);
    }
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    const parsed = HubClaimRequestSchema.safeParse({
      household_id: householdId,
      serial_code: serialCode,
      claim_pin: claimPin.toUpperCase(),
    });
    if (!parsed.success) {
      onFeedback({
        type: "err",
        msg: parsed.error.issues[0]?.message ?? "Mã thiết bị chưa hợp lệ.",
      });
      return;
    }
    setBusy(true);
    try {
      await apiClient.claimHub(parsed.data);
      setQrInput("");
      setSerialCode("");
      setClaimPin("");
      await onClaimed();
      onFeedback({ type: "ok", msg: "Đã ghép nối LUMO Hub vào ngôi nhà." });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Không thể ghép nối Hub.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleClaim(e)} className="space-y-3">
      <div className="space-y-1 min-w-0">
        <label htmlFor="hub-qr" className="block text-xs sm:text-sm font-semibold text-ink">
          Dán nhanh mã QR trên tem đáy Hub (nếu có)
        </label>
        <input
          id="hub-qr"
          type="text"
          value={qrInput}
          onChange={(e) => handleQrChange(e.target.value)}
          placeholder="LUMO2:LH2-8F3K9A2B:7X9P2M4Q"
          className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 min-w-0">
          <label htmlFor="hub-serial" className="block text-xs sm:text-sm font-semibold text-ink">
            Mã Serial Hub
          </label>
          <input
            id="hub-serial"
            type="text"
            required
            value={serialCode}
            onChange={(e) => setSerialCode(e.target.value)}
            placeholder="LH2-8F3K9A2B"
            className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
          />
        </div>
        <div className="space-y-1 min-w-0">
          <label htmlFor="hub-pin" className="block text-xs sm:text-sm font-semibold text-ink">
            Mã PIN ghép nối (8 ký tự)
          </label>
          <input
            id="hub-pin"
            type="text"
            required
            maxLength={8}
            value={claimPin}
            onChange={(e) => setClaimPin(e.target.value.toUpperCase())}
            placeholder="7X9P2M4Q"
            className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm tabular-nums text-ink"
          />
        </div>
      </div>
      <TouchButton type="submit" size="md" fullWidth loading={busy}>
        <Cpu aria-hidden="true" className="h-4 w-4" />
        <span>Ghép nối LUMO Hub</span>
      </TouchButton>
    </form>
  );
}
