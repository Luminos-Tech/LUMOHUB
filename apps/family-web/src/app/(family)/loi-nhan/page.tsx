"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Mic } from "lucide-react";
import { VOICE_SLOTS_ORDERED, type VoiceSlotMeta } from "@lumohub/family-shared";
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

  const [activeSlot, setActiveSlot] = useState<VoiceSlotMeta | null>(null);

  if (loadingBootstrap) return <SkeletonList rows={4} />;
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
          <p className="text-xs sm:text-sm text-ink-secondary">
            Thu giọng nói thật của con cháu để loa LUMO Hub phát lại cho ba mẹ nghe mỗi ngày.
          </p>
        </div>

        <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-bold text-accent-ink tabular-nums">
          Đã thu {voices.length}/4 lời nhắn
        </span>
      </div>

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
        codec="pcm_24k"
        isOffline={!isOnlineBrowser}
        onClose={() => setActiveSlot(null)}
        onChanged={refreshVoices}
      />
    </div>
  );
}
