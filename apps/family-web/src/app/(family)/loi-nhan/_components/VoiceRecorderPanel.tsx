"use client";

import React from "react";
import { Mic, Square } from "lucide-react";
import clsx from "clsx";
import { formatDurationSec } from "@/lib/format";

const RING_R = 36;
const RING_C = 2 * Math.PI * RING_R;
const WAVE_DELAYS = ["0ms", "130ms", "260ms", "100ms", "210ms", "70ms", "180ms"] as const;

interface VoiceRecorderPanelProps {
  recording: boolean;
  elapsedMs: number;
  maxSeconds: number;
  disabled: boolean;
  scripts: readonly string[];
  selectedScriptIdx: number;
  onSelectScript: (idx: number) => void;
  onToggle: () => void;
}

export function VoiceRecorderPanel({
  recording,
  elapsedMs,
  maxSeconds,
  disabled,
  scripts,
  selectedScriptIdx,
  onSelectScript,
  onToggle,
}: VoiceRecorderPanelProps) {
  const ringRatio = Math.min(1, elapsedMs / (maxSeconds * 1000));
  const ringOffset = RING_C * (1 - ringRatio);
  const activeScript = scripts[selectedScriptIdx] ?? scripts[0] ?? "";

  return (
    <div className="lumo-subcard p-4 space-y-3">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="relative h-24 w-24 flex items-center justify-center">
          <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="44" cy="44" r={RING_R} fill="none" strokeWidth="6" className="stroke-border" />
            <circle
              cx="44"
              cy="44"
              r={RING_R}
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={recording ? ringOffset : RING_C}
              className={clsx("lumo-dial-progress", recording ? "stroke-danger-ink" : "stroke-accent-ink")}
            />
          </svg>
          <button
            type="button"
            disabled={disabled}
            aria-label={recording ? "Dừng thu âm" : "Bắt đầu thu âm"}
            onClick={onToggle}
            className={clsx(
              "lumo-pressable absolute h-16 w-16 rounded-full flex items-center justify-center shadow-lumo-card transition-colors disabled:opacity-55",
              recording ? "bg-danger text-on-accent" : "bg-accent text-on-accent hover:bg-accent-hover"
            )}
          >
            {recording ? <Square aria-hidden="true" className="h-6 w-6" /> : <Mic aria-hidden="true" className="h-6 w-6" />}
          </button>
        </div>

        {recording ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-center gap-1.5 h-6" aria-hidden="true">
              {WAVE_DELAYS.map((delay, idx) => (
                <span key={idx} style={{ animationDelay: delay }} className="lumo-wave-bar w-1.5 h-5 rounded-full bg-danger-ink" />
              ))}
            </div>
            <p className="text-sm font-bold text-danger-ink tabular-nums">
              Đang thu {formatDurationSec(elapsedMs)} / {maxSeconds}s · Chạm để dừng
            </p>
          </div>
        ) : (
          <p className="text-xs sm:text-sm font-medium text-ink-secondary">
            Chạm nút micro để thu trực tiếp (tối đa {maxSeconds} giây) hoặc chọn tệp có sẵn.
          </p>
        )}
      </div>

      <div className="pt-2 border-t border-border space-y-2">
        <p className="text-xs font-semibold text-ink-muted">Gợi ý câu mẫu để đọc theo:</p>
        <div className="flex flex-wrap gap-1.5">
          {scripts.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectScript(idx)}
              className={clsx(
                "min-h-[34px] rounded-full border px-3 text-xs font-semibold transition-colors",
                selectedScriptIdx === idx
                  ? "border-accent bg-accent-soft text-accent-ink"
                  : "border-border bg-surface text-ink-secondary hover:border-border-strong"
              )}
            >
              Mẫu {idx + 1}
            </button>
          ))}
        </div>
        <p className="rounded-btn border border-border bg-surface px-3 py-2 text-xs sm:text-sm text-ink italic leading-relaxed">
          &ldquo;{activeScript}&rdquo;
        </p>
      </div>
    </div>
  );
}
