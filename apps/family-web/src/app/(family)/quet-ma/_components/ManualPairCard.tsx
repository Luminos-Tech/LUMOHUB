"use client";

import React, { useState } from "react";
import type { WearMode } from "@lumohub/family-shared";
import { TouchButton } from "@/components/ui/TouchButton";
import { HubClaimForm } from "@/app/(family)/thiet-bi/_components/HubClaimForm";

interface ManualPairCardProps {
  householdId: number;
  hasHub: boolean;
  slotIndex: 1 | 2;
  setSlotIndex: (slot: 1 | 2) => void;
  wearMode: WearMode;
  setWearMode: (mode: WearMode) => void;
  busy: boolean;
  onHubClaimed: () => Promise<void>;
  onPairBand: (rawMac: string) => Promise<void>;
  onFeedback: (fb: { type: "ok" | "err"; msg: string } | null) => void;
}

export function ManualPairCard({
  householdId,
  hasHub,
  slotIndex,
  setSlotIndex,
  wearMode,
  setWearMode,
  busy,
  onHubClaimed,
  onPairBand,
  onFeedback,
}: ManualPairCardProps) {
  const [manualTab, setManualTab] = useState<"hub" | "band">("hub");
  const [macInput, setMacInput] = useState("");

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] sm:text-base font-bold text-ink">Hoặc nhập mã thủ công</h2>
        <div role="tablist" className="flex gap-1 rounded-btn bg-bg-muted p-1 shrink-0">
          {(["hub", "band"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={manualTab === tab}
              onClick={() => setManualTab(tab)}
              className={
                manualTab === tab
                  ? "min-h-[34px] rounded-btn bg-surface px-3 text-xs font-bold text-accent shadow-lumo-card whitespace-nowrap"
                  : "min-h-[34px] rounded-btn px-3 text-xs font-semibold text-ink-secondary whitespace-nowrap"
              }
            >
              {tab === "hub" ? "LUMO Hub" : "LUMO Band"}
            </button>
          ))}
        </div>
      </div>

      {manualTab === "hub" ? (
        <HubClaimForm
          householdId={householdId}
          onClaimed={onHubClaimed}
          onFeedback={onFeedback}
        />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onPairBand(macInput).then(() => setMacInput(""));
          }}
          className="space-y-3"
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              aria-label="Chọn khe Band thủ công"
              value={slotIndex}
              onChange={(e) => setSlotIndex(Number(e.target.value) === 2 ? 2 : 1)}
              className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm font-semibold text-ink"
            >
              <option value={1}>Khe Band 1</option>
              <option value={2}>Khe Band 2</option>
            </select>
            <select
              aria-label="Chọn kiểu đeo thủ công"
              value={wearMode}
              onChange={(e) => setWearMode(e.target.value as WearMode)}
              className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm font-semibold text-ink"
            >
              <option value="wrist_band">Vòng cổ tay</option>
              <option value="chest_pendant">Dây chuyền đeo cổ</option>
            </select>
          </div>
          <input
            type="text"
            required
            aria-label="Mã MAC hoặc chuỗi LUMOBAND"
            value={macInput}
            onChange={(e) => setMacInput(e.target.value)}
            placeholder="LUMOBAND:AA:BB:CC:DD:EE:01"
            className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
          />
          <TouchButton type="submit" size="md" fullWidth disabled={!hasHub} loading={busy}>
            Ghép LUMO Band
          </TouchButton>
        </form>
      )}
    </section>
  );
}
