"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Mic, Volume2 } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonHero } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { IconActionButton } from "@/components/ui/SettingsList";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { NoHouseholdCard } from "@/app/(family)/binh-an/_components/NoHouseholdCard";
import { HeroStatusCard } from "@/app/(family)/binh-an/_components/HeroStatusCard";
import { DevicesCompanionPanel } from "@/app/(family)/binh-an/_components/DevicesCompanionPanel";
import { TodayScheduleGlanceCard } from "@/app/(family)/binh-an/_components/TodayScheduleGlanceCard";
import { QuickSpeakSheet } from "@/app/(family)/binh-an/_components/QuickSpeakSheet";
import { NearFieldBandBanner } from "@/app/(family)/thiet-bi/_components/NearFieldBandBanner";
import { HubDeviceCard } from "@/app/(family)/thiet-bi/_components/HubDeviceCard";
import { BandSheetContent } from "@/app/(family)/thiet-bi/_components/BandSheetContent";

type DeviceSheetType = "hub" | "band" | null;

export default function BinhAnPage() {
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const loadingOverview = useFamilyStore((s) => s.loadingOverview);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const voices = useFamilyStore((s) => s.voices);
  const schedules = useFamilyStore((s) => s.schedules);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);
  const refreshElders = useFamilyStore((s) => s.refreshElders);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<DeviceSheetType>(null);
  const [quickBusyId, setQuickBusyId] = useState<number | null>(null);
  const [sentVoiceId, setSentVoiceId] = useState<number | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const sentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
  }, []);

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

  const occupiedSlots = useMemo(
    () => (overview?.bands ?? []).map((b) => b.slot_index),
    [overview?.bands]
  );

  const handleQuickVoicePlay = async (voiceId: number) => {
    if (!overview?.hub) return;
    setQuickBusyId(voiceId);
    setVoiceError(null);
    try {
      await apiClient.speakNow(overview.hub.id, {
        mode: "voice_slot",
        text: null,
        voice_message_id: voiceId,
        override_quiet_hours: false,
      });
      setSentVoiceId(voiceId);
      if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
      sentTimerRef.current = setTimeout(() => setSentVoiceId(null), 2000);
    } catch (err) {
      setVoiceError(err instanceof ApiError ? err.message : "Chưa thể phát lời nhắn lúc này.");
    } finally {
      setQuickBusyId(null);
    }
  };

  if (loadingBootstrap || (loadingOverview && !overview)) {
    return <SkeletonHero />;
  }

  if (errorMessage && !overview) {
    return (
      <ErrorStateCard
        message={errorMessage}
        onRetry={() => void (households.length ? refreshOverview() : bootstrap())}
      />
    );
  }

  if (households.length === 0) {
    return <NoHouseholdCard />;
  }

  if (!overview) {
    return (
      <ErrorStateCard
        message="Chưa nhận được tổng quan ngôi nhà. Vui lòng thử lại."
        onRetry={() => void refreshOverview()}
      />
    );
  }

  const householdId = activeHouseholdId ?? overview.household.id ?? 0;

  return (
    <div className="space-y-4">
      {overview.hub ? (
        <NearFieldBandBanner
          hubId={overview.hub.id}
          occupiedSlots={occupiedSlots}
          onPaired={refreshHardware}
          onError={setBannerError}
        />
      ) : null}

      {bannerError ? (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          {bannerError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 lg:col-start-1 lg:col-span-7">
          <HeroStatusCard
            overview={overview}
            onOpenHubSheet={() => setDeviceSheet("hub")}
            onOpenBandSheet={() => setDeviceSheet("band")}
          />
        </div>

        <div className="min-w-0 lg:col-start-8 lg:col-span-5 lg:row-start-1 lg:row-span-3">
          <DevicesCompanionPanel
            overview={overview}
            onSpeakClick={() => setSpeakOpen(true)}
            onOpenHubSheet={() => setDeviceSheet("hub")}
            onManageBands={() => setDeviceSheet("band")}
          />
        </div>

        <div className="min-w-0 lg:col-start-1 lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          <TodayScheduleGlanceCard schedules={schedules} />

          <section className="lumo-group p-4 sm:p-5 space-y-3 h-full">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Mic aria-hidden="true" className="h-4 w-4 text-warm-ink shrink-0" />
                <h2 className="text-[15px] sm:text-base font-bold text-ink whitespace-nowrap">Lời nhắn</h2>
                <span className="text-xs font-semibold text-ink-muted tabular-nums">{voices.length}/4</span>
              </div>
              <IconActionButton href="/loi-nhan" label="Quản lý lời nhắn">
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </IconActionButton>
            </div>

            {voices.length > 0 && overview.hub ? (
              <div className="flex flex-wrap gap-2">
                {voices.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={quickBusyId !== null}
                    onClick={() => void handleQuickVoicePlay(v.id)}
                    className="lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-warm-soft/75 px-3 py-1 text-xs font-semibold text-warm-ink hover:bg-warm-soft disabled:opacity-60"
                  >
                    {sentVoiceId === v.id ? (
                      <Check aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink shrink-0" />
                    ) : (
                      <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-warm-ink shrink-0" />
                    )}
                    <span className="truncate max-w-[140px]">{v.title}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-ink-secondary">
                {voices.length > 0 ? "Ghép Hub để phát nhanh." : "Chưa có bản thu nào."}
              </p>
            )}

            {voiceError ? (
              <p role="alert" className="text-xs font-semibold text-danger-ink">
                {voiceError}
              </p>
            ) : null}
          </section>
        </div>
      </div>

      <QuickSpeakSheet
        open={speakOpen}
        householdId={householdId}
        hubId={overview.hub?.id ?? null}
        voices={voices}
        quickVoices={overview.quick_voices}
        onVoicesChanged={refreshVoices}
        onClose={() => setSpeakOpen(false)}
      />

      <SettingsSheet
        open={deviceSheet !== null}
        title={deviceSheet === "hub" ? "LUMO Hub" : `LUMO Band (${overview.bands.length}/2)`}
        onClose={() => setDeviceSheet(null)}
      >
        {deviceSheet === "hub" ? (
          <HubDeviceCard
            householdId={householdId}
            timezone={overview.household.timezone}
            hub={overview.hub}
            embedded
            onChanged={refreshOverview}
            onSaved={() => setDeviceSheet(null)}
          />
        ) : deviceSheet === "band" ? (
          <BandSheetContent
            hubId={overview.hub?.id ?? null}
            bands={overview.bands}
            elders={elders}
            onChanged={refreshHardware}
          />
        ) : null}
      </SettingsSheet>
    </div>
  );
}
