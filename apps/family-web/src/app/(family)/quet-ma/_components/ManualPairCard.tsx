"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";
import { motion } from "motion/react";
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
  onPairBand: (rawMac: string) => Promise<boolean>;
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
    <section className="pt-4 border-t border-border space-y-3 min-w-0">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full min-h-[40px] flex items-center justify-between gap-2 text-left"
      >
        <div className="min-w-0">
          <h2 className="text-[15px] sm:text-base font-bold text-ink">Không quét được? Nhập mã thủ công</h2>
          <p className="text-xs text-ink-muted">Nhập mã serial LUMO Hub hoặc mã trên hộp LUMO Band</p>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={clsx("h-5 w-5 text-ink-secondary shrink-0 transition-transform duration-200", expanded && "rotate-180")}
        />
      </button>

      {expanded ? (
        <div className="pt-3 border-t border-border space-y-3">
          <div role="tablist" className="grid grid-cols-2 gap-1 rounded-btn bg-bg-muted p-1">
            {(["hub", "band"] as const).map((tab) => {
              const selected = manualTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setManualTab(tab)}
                  className={clsx(
                    "relative isolate z-0 min-h-[36px] rounded-btn px-3 text-xs font-bold whitespace-nowrap transition-colors",
                    selected ? "text-accent-ink" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {selected ? (
                    <motion.span
                      layoutId="manual-pair-tab"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-btn bg-surface shadow-lumo-card -z-10"
                    />
                  ) : null}
                  <span className="relative z-10">{tab === "hub" ? "LUMO Hub" : "LUMO Band"}</span>
                </button>
              );
            })}
          </div>

          {manualTab === "hub" ? (
            <HubClaimForm householdId={householdId} onClaimed={onHubClaimed} onFeedback={onFeedback} />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onPairBand(macInput).then((ok) => {
                  if (ok) setMacInput("");
                });
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2">
                {([1, 2] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={slotIndex === s}
                    onClick={() => setSlotIndex(s)}
                    className={clsx(
                      "lumo-pressable min-h-[40px] rounded-btn px-3 text-xs font-bold transition-colors",
                      slotIndex === s
                        ? "bg-accent-soft text-accent-ink ring-1 ring-accent/50"
                        : "bg-bg-muted text-ink-secondary hover:text-ink"
                    )}
                  >
                    Band {s}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(["wrist_band", "chest_pendant"] as const).map((wm) => (
                  <button
                    key={wm}
                    type="button"
                    aria-pressed={wearMode === wm}
                    onClick={() => setWearMode(wm)}
                    className={clsx(
                      "lumo-pressable min-h-[40px] rounded-btn px-3 text-xs font-bold transition-colors",
                      wearMode === wm
                        ? "bg-accent-soft text-accent-ink ring-1 ring-accent/50"
                        : "bg-bg-muted text-ink-secondary hover:text-ink"
                    )}
                  >
                    {wm === "wrist_band" ? "Band đeo tay" : "Band đeo cổ"}
                  </button>
                ))}
              </div>

              <input
                type="text"
                required
                aria-label="Mã trên tem hộp LUMO Band"
                value={macInput}
                onChange={(e) => setMacInput(e.target.value)}
                placeholder="Nhập mã định danh trên hộp Band"
                className="w-full min-w-0 min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-base sm:text-sm text-ink"
              />
              <TouchButton type="submit" size="md" fullWidth disabled={!hasHub} loading={busy}>
                Ghép LUMO Band vào Hub
              </TouchButton>
            </form>
          )}
        </div>
      ) : null}
    </section>
  );
}
