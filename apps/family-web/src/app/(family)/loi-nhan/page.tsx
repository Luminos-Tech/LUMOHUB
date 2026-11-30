"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic } from "lucide-react";
import {
  isHubHeartbeatStale,
  VOICE_SLOTS_ORDERED,
  type VoiceSlotMeta,
} from "@lumohub/family-shared";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { VoiceStudioHero } from "@/app/(family)/loi-nhan/_components/VoiceStudioHero";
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
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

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
  const hub = overview?.hub ?? null;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));

  const openNextSlot = () => {
    const nextUnrecorded = VOICE_SLOTS_ORDERED.find((s) => !bySlot.has(s.slot_key));
    setActiveSlot(nextUnrecorded ?? VOICE_SLOTS_ORDERED[0] ?? null);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <VoiceStudioHero
        voices={voices}
        hubOnline={hubOnline}
        hasHub={Boolean(hub)}
        onQuickRecordNext={openNextSlot}
      />

      <div className="grid gap-4 sm:grid-cols-2">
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
    </div>
  );
}
