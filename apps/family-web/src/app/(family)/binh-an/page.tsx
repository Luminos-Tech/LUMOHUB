"use client";

import React, { useState } from "react";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonHero } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { NoHouseholdCard } from "@/app/(family)/binh-an/_components/NoHouseholdCard";
import { HeroStatusCard } from "@/app/(family)/binh-an/_components/HeroStatusCard";
import { BandsSummaryCard } from "@/app/(family)/binh-an/_components/BandsSummaryCard";
import { HomeHardwareGlanceCard } from "@/app/(family)/binh-an/_components/HomeHardwareGlanceCard";
import { TodayScheduleGlanceCard } from "@/app/(family)/binh-an/_components/TodayScheduleGlanceCard";
import { QuickSpeakSheet } from "@/app/(family)/binh-an/_components/QuickSpeakSheet";

export default function BinhAnPage() {
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const loadingOverview = useFamilyStore((s) => s.loadingOverview);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const households = useFamilyStore((s) => s.households);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const voices = useFamilyStore((s) => s.voices);
  const schedules = useFamilyStore((s) => s.schedules);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);

  const [speakOpen, setSpeakOpen] = useState(false);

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

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div className="space-y-5 lg:col-span-7">
          <HeroStatusCard
            overview={overview}
            elders={elders}
            onSpeakClick={() => setSpeakOpen(true)}
          />
          <BandsSummaryCard bands={overview.bands} />
        </div>

        <div className="space-y-5 lg:col-span-5">
          <HomeHardwareGlanceCard overview={overview} voices={voices} />
          <TodayScheduleGlanceCard schedules={schedules} />
        </div>
      </div>

      <QuickSpeakSheet
        open={speakOpen}
        hubId={overview.hub?.id ?? null}
        quickVoices={overview.quick_voices}
        onClose={() => setSpeakOpen(false)}
      />
    </div>
  );
}
