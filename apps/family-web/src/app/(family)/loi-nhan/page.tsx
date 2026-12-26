"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Mic } from "lucide-react";
import {
  VOICE_SLOTS_ORDERED,
  isCustomVoiceSlot,
  resolveHubAudioCodec,
  type VoiceRead,
  type VoiceSlotMeta,
} from "@lumohub/family-shared";
import { useFamilyStore } from "@/stores/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { VoiceStudioHero } from "@/app/(family)/loi-nhan/_components/VoiceStudioHero";
import { VoiceSlotCard } from "@/app/(family)/loi-nhan/_components/VoiceSlotCard";
import { VoiceSlotSheet } from "@/app/(family)/loi-nhan/_components/VoiceSlotSheet";
import { CustomVoiceSheet } from "@/app/(family)/loi-nhan/_components/CustomVoiceSheet";

type ActiveSheetTarget =
  | { kind: "preset"; slot: VoiceSlotMeta }
  | { kind: "custom"; voiceId: number }
  | null;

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

  const [sheetTarget, setSheetTarget] = useState<ActiveSheetTarget>(null);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);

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
  const customVoices: VoiceRead[] = voices.filter((v) => isCustomVoiceSlot(v.slot_key));
  const hub = overview?.hub ?? null;
  const codec = resolveHubAudioCodec(hub?.capabilities);
  const activeSlot = sheetTarget?.kind === "preset" ? sheetTarget.slot : null;
  const activeVoice =
    sheetTarget?.kind === "preset"
      ? bySlot.get(sheetTarget.slot.slot_key)
      : sheetTarget?.kind === "custom"
        ? voices.find((v) => v.id === sheetTarget.voiceId)
        : undefined;

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-5">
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
            onOpenSheet={() => setSheetTarget({ kind: "preset", slot })}
          />
        ))}
      </section>

      {customVoices.length > 0 ? (
        <section className="lumo-group divide-y divide-border overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Lời nhắn thêm ({customVoices.length})
            </span>
          </div>
          {customVoices.map((voice) => (
            <VoiceSlotCard
              key={voice.id}
              title={voice.title}
              voice={voice}
              hubId={hub?.id ?? null}
              isOffline={!isOnlineBrowser}
              onOpenSheet={() => setSheetTarget({ kind: "custom", voiceId: voice.id })}
            />
          ))}
        </section>
      ) : null}

      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={() => setCustomSheetOpen(true)}
          aria-label="Ghi âm thêm lời nhắn"
          title="Ghi âm lời nhắn"
          className="lumo-pressable h-14 w-14 rounded-full bg-danger text-on-accent ring-4 ring-danger-soft shadow-lg flex items-center justify-center hover:opacity-90"
        >
          <Mic aria-hidden="true" className="h-6 w-6" />
        </button>
      </div>

      <VoiceSlotSheet
        open={sheetTarget !== null}
        slot={activeSlot}
        voice={activeVoice}
        householdId={activeHouseholdId}
        hubId={hub?.id ?? null}
        codec={codec}
        isOffline={!isOnlineBrowser}
        onClose={() => setSheetTarget(null)}
        onChanged={refreshVoices}
      />

      <CustomVoiceSheet
        open={customSheetOpen}
        householdId={activeHouseholdId}
        codec={codec}
        isOffline={!isOnlineBrowser}
        onClose={() => setCustomSheetOpen(false)}
        onSaved={refreshVoices}
      />
    </div>
  );
}
