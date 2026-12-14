"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic } from "lucide-react";
import { VOICE_SLOTS_ORDERED, type VoiceSlotMeta } from "@lumohub/family-shared";
import { type CustomVoiceMemo, listCustomVoiceMemos } from "@/lib/custom-voice-store";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { VoiceStudioHero } from "@/app/(family)/loi-nhan/_components/VoiceStudioHero";
import { VoiceSlotCard } from "@/app/(family)/loi-nhan/_components/VoiceSlotCard";
import { VoiceSlotSheet } from "@/app/(family)/loi-nhan/_components/VoiceSlotSheet";
import { CustomVoiceListCard } from "@/app/(family)/loi-nhan/_components/CustomVoiceListCard";
import { CustomVoiceSheet } from "@/app/(family)/loi-nhan/_components/CustomVoiceSheet";

export default function LoiNhanPage() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const voices = useFamilyStore((s) => s.voices);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [activeSlot, setActiveSlot] = useState<VoiceSlotMeta | null>(null);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);
  const [customMemos, setCustomMemos] = useState<CustomVoiceMemo[]>([]);

  const reloadCustomMemos = useCallback(async () => {
    if (activeHouseholdId === null) {
      setCustomMemos([]);
      return;
    }
    const items = await listCustomVoiceMemos(activeHouseholdId);
    setCustomMemos(items);
  }, [activeHouseholdId]);

  useEffect(() => {
    void reloadCustomMemos();
  }, [reloadCustomMemos]);

  if (loadingBootstrap) return <SkeletonList rows={4} />;
  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  if (activeHouseholdId === null) {
    return (
      <EmptyStateCard
        icon={<Mic className="h-6 w-6" />}
        title="Chưa có ngôi nhà"
        description="Tạo nhà hoặc nhập mã mời tại mục Bình An."
        ctaLabel="Về Bình An"
        onAction={() => router.push("/binh-an")}
      />
    );
  }

  const bySlot = new Map(voices.map((v) => [v.slot_key, v]));
  const hub = overview?.hub ?? null;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <VoiceStudioHero
        voices={voices}
        callableElder={elders.find((e) => Boolean(e.phone?.trim()))}
      />

      <section className="lumo-group divide-y divide-border overflow-hidden">
        {VOICE_SLOTS_ORDERED.map((slot) => (
          <VoiceSlotCard
            key={slot.slot_key}
            slot={slot}
            voice={bySlot.get(slot.slot_key)}
            hubId={hub?.id ?? null}
            isOffline={!isOnlineBrowser}
            onOpenSheet={() => setActiveSlot(slot)}
          />
        ))}
      </section>

      <CustomVoiceListCard
        memos={customMemos}
        householdId={activeHouseholdId}
        codec="pcm_24k"
        isOffline={!isOnlineBrowser}
        onLocalChanged={reloadCustomMemos}
        onHubSynced={refreshVoices}
      />

      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={() => setCustomSheetOpen(true)}
          aria-label="Ghi âm thêm lời nhắn"
          title="Ghi âm thêm"
          className="lumo-pressable h-14 w-14 rounded-full bg-danger text-on-accent ring-4 ring-danger-soft shadow-lg flex items-center justify-center hover:opacity-90"
        >
          <Mic aria-hidden="true" className="h-6 w-6" />
        </button>
      </div>

      <VoiceSlotSheet
        open={activeSlot !== null}
        slot={activeSlot}
        voice={activeSlot ? bySlot.get(activeSlot.slot_key) : undefined}
        householdId={activeHouseholdId}
        hubId={hub?.id ?? null}
        codec="pcm_24k"
        isOffline={!isOnlineBrowser}
        onClose={() => setActiveSlot(null)}
        onChanged={refreshVoices}
      />

      <CustomVoiceSheet
        open={customSheetOpen}
        householdId={activeHouseholdId}
        codec="pcm_24k"
        isOffline={!isOnlineBrowser}
        onClose={() => setCustomSheetOpen(false)}
        onLocalSaved={reloadCustomMemos}
        onHubSynced={refreshVoices}
      />
    </div>
  );
}

