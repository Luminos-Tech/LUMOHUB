"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { ChevronRight, Mic } from "lucide-react";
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

  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<DeviceSheetType>(null);
  const [bannerFeedback, setBannerFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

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
  const occupiedSlots = overview.bands.map((b) => b.slot_index);

  return (
    <div className="space-y-4">
      {overview.hub ? (
        <NearFieldBandBanner
          hubId={overview.hub.id}
          occupiedSlots={occupiedSlots}
          onPaired={refreshHardware}
          onFeedback={setBannerFeedback}
        />
      ) : null}

      {bannerFeedback ? (
        <p
          role="status"
          className={
            bannerFeedback.type === "ok"
              ? "text-sm font-semibold text-safe-ink"
              : "text-sm font-semibold text-danger-ink"
          }
        >
          {bannerFeedback.msg}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 lg:col-start-1 lg:col-span-7">
          <HeroStatusCard
            overview={overview}
            elders={elders}
            onSpeakClick={() => setSpeakOpen(true)}
            onOpenHubSheet={() => setDeviceSheet("hub")}
          />
        </div>

        <div className="min-w-0 lg:col-start-8 lg:col-span-5 lg:row-start-1 lg:row-span-3">
          <DevicesCompanionPanel
            overview={overview}
            onOpenHubSheet={() => setDeviceSheet("hub")}
            onManageBands={() => setDeviceSheet("band")}
            onHardwareChanged={refreshHardware}
          />
        </div>

        <div className="min-w-0 lg:col-start-1 lg:col-span-7">
          <TodayScheduleGlanceCard schedules={schedules} />
        </div>

        <div className="min-w-0 lg:col-start-1 lg:col-span-7">
          <Link
            href="/loi-nhan"
            className="lumo-pressable lumo-card p-4 flex items-center justify-between gap-3 hover:border-border-strong"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-9 w-9 rounded-subcard bg-accent-soft text-accent-ink flex items-center justify-center shrink-0">
                <Mic aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm sm:text-[15px] font-bold text-ink">Lời nhắn giọng gia đình</p>
                <p className="text-xs text-ink-secondary tabular-nums">
                  {voices.length > 0
                    ? `Đã thu ${voices.length} / 4 lời nhắn sẵn sàng phát`
                    : "Chưa có bản ghi nào, chạm để thu câu đầu tiên"}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-accent-ink tabular-nums shrink-0 whitespace-nowrap">
              <span>{voices.length}/4</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </span>
          </Link>
        </div>
      </div>

      <QuickSpeakSheet
        open={speakOpen}
        hubId={overview.hub?.id ?? null}
        quickVoices={overview.quick_voices}
        onClose={() => setSpeakOpen(false)}
      />

      <SettingsSheet
        open={deviceSheet !== null}
        title={deviceSheet === "hub" ? "Loa LUMO Hub" : `Vòng đeo LUMO Band (${overview.bands.length}/2)`}
        subtitle={
          deviceSheet === "hub"
            ? "Pin dự phòng, âm lượng loa & vòng đèn Halo"
            : "Ghép vòng đeo tay / dây chuyền và gán cho ba mẹ"
        }
        onClose={() => setDeviceSheet(null)}
      >
        {deviceSheet === "hub" ? (
          <HubDeviceCard
            householdId={householdId}
            timezone={overview.household.timezone}
            hub={overview.hub}
            embedded
            onChanged={refreshOverview}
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
