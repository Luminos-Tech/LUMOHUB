"use client";

import React from "react";
import Image from "next/image";
import { CheckCircle2, RotateCcw, Watch } from "lucide-react";
import { motion } from "motion/react";
import type { ElderRead, WearMode } from "@lumohub/family-shared";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

export type ScannedPayload =
  | { kind: "hub"; serial_code: string; claim_pin: string; raw: string }
  | { kind: "band"; ble_mac: string; raw: string };

interface ScannedConfirmCardProps {
  scanned: ScannedPayload;
  hasHub: boolean;
  elders: ElderRead[];
  assignedElderIds: Set<number>;
  slotIndex: 1 | 2;
  setSlotIndex: (slot: 1 | 2) => void;
  wearMode: WearMode;
  setWearMode: (mode: WearMode) => void;
  elderId: string;
  setElderId: (id: string) => void;
  busy: boolean;
  onRescan: () => void;
  onConfirmHub: () => void;
  onConfirmBand: (mac: string) => void;
}

export function ScannedConfirmCard({
  scanned,
  hasHub,
  elders,
  assignedElderIds,
  slotIndex,
  setSlotIndex,
  wearMode,
  setWearMode,
  elderId,
  setElderId,
  busy,
  onRescan,
  onConfirmHub,
  onConfirmBand,
}: ScannedConfirmCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      className="space-y-3.5 min-w-0"
    >
      <div className="flex items-center justify-between gap-2">
        <StatusBadge tone="safe" label="Đã đọc được mã QR LUMO" />
        <TouchButton variant="ghost" size="sm" onClick={onRescan}>
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Quét lại</span>
        </TouchButton>
      </div>

      {scanned.kind === "hub" ? (
        <div className="lumo-subcard p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <Image
              src="/images/products/hub-front-hero.webp"
              alt="LUMO Hub"
              width={60}
              height={60}
              className="h-15 w-15 rounded-subcard border border-border bg-surface object-cover shrink-0"
            />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm sm:text-[15px] font-bold text-ink">LUMO Hub</p>
              <p className="text-xs sm:text-sm font-mono text-ink-secondary break-all">
                Mã máy {scanned.serial_code} · PIN {scanned.claim_pin}
              </p>
            </div>
          </div>
          <TouchButton fullWidth size="md" loading={busy} onClick={onConfirmHub}>
            <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
            <span>Xác nhận ghép LUMO Hub vào nhà</span>
          </TouchButton>
        </div>
      ) : (
        <div className="lumo-subcard p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <Image
              src={wearMode === "chest_pendant" ? "/images/products/band-pendant.webp" : "/images/products/band-wrist.webp"}
              alt="LUMO Band"
              width={60}
              height={60}
              className="h-15 w-15 rounded-subcard border border-border bg-surface object-cover shrink-0"
            />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm sm:text-[15px] font-bold text-ink">LUMO Band</p>
              <p className="text-xs sm:text-sm text-ink-secondary">Thiết bị đeo thông minh · Sẵn sàng ghép nối</p>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <select
              aria-label="Chọn vị trí LUMO Band"
              value={slotIndex}
              onChange={(e) => setSlotIndex(Number(e.target.value) === 2 ? 2 : 1)}
              className="w-full min-w-0 min-h-[42px] rounded-btn border border-border bg-surface px-3 text-base sm:text-sm font-semibold text-ink"
            >
              <option value={1}>Band 1</option>
              <option value={2}>Band 2</option>
            </select>
            <select
              aria-label="Chọn kiểu đeo"
              value={wearMode}
              onChange={(e) => setWearMode(e.target.value as WearMode)}
              className="w-full min-w-0 min-h-[42px] rounded-btn border border-border bg-surface px-3 text-base sm:text-sm font-semibold text-ink"
            >
              <option value="wrist_band">Band đeo tay</option>
              <option value="chest_pendant">Band đeo cổ</option>
            </select>
            <select
              aria-label="Gán cho ba mẹ"
              value={elderId}
              onChange={(e) => setElderId(e.target.value)}
              className="w-full min-w-0 min-h-[42px] rounded-btn border border-border bg-surface px-3 text-base sm:text-sm font-semibold text-ink"
            >
              <option value="">Gán sau</option>
              {elders.map((el) => {
                const taken = assignedElderIds.has(el.id);
                return (
                  <option key={el.id} value={String(el.id)} disabled={taken}>
                    {el.display_name}{taken ? " (đã có Band)" : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <TouchButton
            fullWidth
            size="md"
            disabled={!hasHub}
            loading={busy}
            onClick={() => onConfirmBand(scanned.ble_mac)}
          >
            <Watch aria-hidden="true" className="h-4 w-4" />
            <span>{hasHub ? `Xác nhận ghép Band ${slotIndex}` : "Cần ghép LUMO Hub trước"}</span>
          </TouchButton>
        </div>
      )}
    </motion.div>
  );
}
