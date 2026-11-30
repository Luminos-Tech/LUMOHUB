"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";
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
  const [expanded, setExpanded] = useState(false);
  const [manualTab, setManualTab] = useState<"hub" | "band">("hub");
  const [macInput, setMacInput] = useState("");

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-3 min-w-0">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full min-h-[40px] flex items-center justify-between gap-2 text-left"
      >
        <div className="min-w-0">
          <h2 className="text-[15px] sm:text-base font-bold text-ink">Không quét được? Nhập mã thủ công</h2>
          <p className="text-xs text-ink-muted">Nhập mã serial hoặc mã trên tem hộp thiết bị</p>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={clsx("h-5 w-5 text-ink-secondary shrink-0 transition-transform duration-200", expanded && "rotate-180")}
        />
      </button>

      {expanded ? (
        <div className="pt-2 border-t border-border space-y-3">
          <div role="tablist" className="inline-flex gap-1 rounded-btn bg-bg-muted p-1">
            {(["hub", "band"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={manualTab === tab}
                onClick={() => setManualTab(tab)}
                className={
                  manualTab === tab
                    ? "min-h-[34px] rounded-btn bg-surface px-3 text-xs font-bold text-accent-ink shadow-lumo-card whitespace-nowrap"
                    : "min-h-[34px] rounded-btn px-3 text-xs font-semibold text-ink-secondary whitespace-nowrap"
                }
              >
                {tab === "hub" ? "Loa LUMO Hub" : "Vòng đeo Band"}
              </button>
            ))}
          </div>

          {manualTab === "hub" ? (
            <HubClaimForm householdId={householdId} onClaimed={onHubClaimed} onFeedback={onFeedback} />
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
                  aria-label="Chọn vị trí vòng đeo thủ công"
                  value={slotIndex}
                  onChange={(e) => setSlotIndex(Number(e.target.value) === 2 ? 2 : 1)}
                  className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm font-semibold text-ink"
                >
                  <option value={1}>Vòng đeo 1</option>
                  <option value={2}>Vòng đeo 2</option>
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
                aria-label="Mã trên tem hộp vòng đeo"
                value={macInput}
                onChange={(e) => setMacInput(e.target.value)}
                placeholder="Nhập mã định danh trên vòng đeo"
                className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
              />
              <TouchButton type="submit" size="md" fullWidth disabled={!hasHub} loading={busy}>
                Ghép vòng đeo
              </TouchButton>
            </form>
          )}
        </div>
      ) : null}
    </section>
  );
}
