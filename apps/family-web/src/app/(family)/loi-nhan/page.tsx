"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, Settings2 } from "lucide-react";
import {
  type AudioCodec,
  VOICE_SLOTS_ORDERED,
  type VoiceSlotMeta,
} from "@lumohub/family-shared";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { VoiceSlotCard } from "@/app/(family)/loi-nhan/_components/VoiceSlotCard";
import { VoiceSlotSheet } from "@/app/(family)/loi-nhan/_components/VoiceSlotSheet";

export default function LoiNhanPage() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const voices = useFamilyStore((s) => s.voices);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [codec, setCodec] = useState<AudioCodec>("pcm_24k");
  const [showCodecOptions, setShowCodecOptions] = useState(false);
  const [activeSlot, setActiveSlot] = useState<VoiceSlotMeta | null>(null);

  if (loadingBootstrap) {
    return <SkeletonList rows={4} />;
  }

  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  if (activeHouseholdId === null) {
    return (
      <EmptyStateCard
        icon={<Mic className="h-6 w-6" />}
        title="Chưa có ngôi nhà để lưu lời nhắn"
        description="Hãy tạo ngôi nhà hoặc tham gia bằng mã mời 6 số ở mục Bình An trước."
        ctaLabel="Về mục Bình An"
        onAction={() => router.push("/binh-an")}
      />
    );
  }

  const bySlot = new Map(voices.map((v) => [v.slot_key, v]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-[22px] font-bold text-ink leading-snug text-balance">
            Lời nhắn gia đình
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary tabular-nums">
            Đã thu {voices.length} / 4 ô cố định để phát trực tiếp cho ba mẹ nghe qua loa Hub.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCodecOptions((v) => !v)}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-btn border border-border bg-surface px-3 text-xs sm:text-sm font-semibold text-ink-secondary hover:bg-bg-muted whitespace-nowrap shrink-0"
        >
          <Settings2 aria-hidden="true" className="h-4 w-4 text-accent" />
          <span>{codec === "pcm_16k" ? "Bộ nhớ Dev 4MB" : "Bộ nhớ 16MB"}</span>
        </button>
      </div>

      {showCodecOptions ? (
        <div className="lumo-subcard p-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs sm:text-sm font-semibold text-ink">Chọn cấu hình bộ nhớ LittleFS của Hub:</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCodec("pcm_24k")}
              className={
                codec === "pcm_24k"
                  ? "min-h-[38px] rounded-btn border border-accent bg-accent-soft px-3 text-xs sm:text-sm font-semibold text-accent whitespace-nowrap"
                  : "min-h-[38px] rounded-btn border border-border bg-surface px-3 text-xs sm:text-sm font-semibold text-ink-secondary whitespace-nowrap"
              }
            >
              Chuẩn 16MB (tối đa 30s)
            </button>
            <button
              type="button"
              onClick={() => setCodec("pcm_16k")}
              className={
                codec === "pcm_16k"
                  ? "min-h-[38px] rounded-btn border border-accent bg-accent-soft px-3 text-xs sm:text-sm font-semibold text-accent whitespace-nowrap"
                  : "min-h-[38px] rounded-btn border border-border bg-surface px-3 text-xs sm:text-sm font-semibold text-ink-secondary whitespace-nowrap"
              }
            >
              Dev 4MB (tối đa 15s)
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {VOICE_SLOTS_ORDERED.map((slot) => (
          <VoiceSlotCard
            key={slot.slot_key}
            slot={slot}
            voice={bySlot.get(slot.slot_key)}
            hubId={overview?.hub?.id ?? null}
            isOffline={!isOnlineBrowser}
            onOpenSheet={() => setActiveSlot(slot)}
          />
        ))}
      </div>

      <VoiceSlotSheet
        open={activeSlot !== null}
        slot={activeSlot}
        voice={activeSlot ? bySlot.get(activeSlot.slot_key) : undefined}
        householdId={activeHouseholdId}
        hubId={overview?.hub?.id ?? null}
        codec={codec}
        isOffline={!isOnlineBrowser}
        onClose={() => setActiveSlot(null)}
        onChanged={refreshVoices}
      />
    </div>
  );
}
