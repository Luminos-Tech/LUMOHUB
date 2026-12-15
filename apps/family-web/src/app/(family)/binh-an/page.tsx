"use client";

import React, { useCallback, useMemo, useState } from "react";
import type { ScheduleRead } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonHero } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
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
  const refreshSchedules = useFamilyStore((s) => s.refreshSchedules);

  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<DeviceSheetType>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

  const occupiedSlots = useMemo(
    () => (overview?.bands ?? []).map((b) => b.slot_index),
    [overview?.bands]
  );

  const handleToggleScheduleComplete = useCallback(
    async (item: ScheduleRead, targetCompletedDate: string | null) => {
      setBannerError(null);
      try {
        await apiClient.patchSchedule(item.id, { completed_date: targetCompletedDate });
        await refreshSchedules();
      } catch (err) {
        setBannerError(err instanceof ApiError ? err.message : "Chưa cập nhật được lịch nhắc.");
      }
    },
    [refreshSchedules]
  );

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

        <div className="min-w-0 lg:col-start-1 lg:col-span-7">
          <TodayScheduleGlanceCard
            schedules={schedules}
            timezone={overview.household.timezone}
            onToggleComplete={handleToggleScheduleComplete}
          />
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
