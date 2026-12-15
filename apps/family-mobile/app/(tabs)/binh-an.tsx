import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonHero } from "@/components/ui/Skeleton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type BinhAnDeviceSheet, DeviceControlModals } from "@/features/binh-an/DeviceControlModals";
import { DevicesCompanionPanel } from "@/features/binh-an/DevicesCompanionPanel";
import { HeroStatusCard } from "@/features/binh-an/HeroStatusCard";
import { NoHouseholdCard } from "@/features/binh-an/NoHouseholdCard";
import { QuickSpeakModal } from "@/features/binh-an/QuickSpeakModal";
import { TodayScheduleGlanceCard } from "@/features/binh-an/TodayScheduleGlanceCard";
import { NearFieldBandBanner } from "@/features/thiet-bi/NearFieldBandBanner";
import { usePullRefresh } from "@/hooks/usePullRefresh";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

export default function BinhAnScreen() {
  const { colors } = useLumoTheme();
  const user = useFamilyStore((s) => s.user);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const voices = useFamilyStore((s) => s.voices);
  const schedules = useFamilyStore((s) => s.schedules);
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const loadingOverview = useFamilyStore((s) => s.loadingOverview);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);
  const refreshElders = useFamilyStore((s) => s.refreshElders);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);
  const refreshSchedules = useFamilyStore((s) => s.refreshSchedules);

  const { refreshing, onRefresh } = usePullRefresh();
  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<BinhAnDeviceSheet>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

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

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar
        title={user?.full_name ? `Xin chào, ${user.full_name}` : "LUMO Gia Đình"}
        subtitle={overview?.household.name ?? "An tâm mỗi ngày"}
      />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 12 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.accentInk} />
        }
      >
        {loadingBootstrap || (loadingOverview && !overview) ? (
          <SkeletonHero />
        ) : errorMessage && !overview && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <NoHouseholdCard onDone={bootstrap} />
        ) : !overview ? (
          <ErrorStateCard
            message={errorMessage ?? "Chưa thể tải trạng thái ngôi nhà."}
            onRetry={() => void refreshOverview()}
            retrying={loadingOverview}
          />
        ) : (
          <View style={{ gap: 12 }}>
            {overview.hub ? (
              <NearFieldBandBanner
                hubId={overview.hub.id}
                occupiedSlots={overview.bands.map((b) => b.slot_index)}
                onPaired={refreshHardware}
                onError={setBannerError}
              />
            ) : null}

            {bannerError ? (
              <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
                <AppText variant="caption" color={colors.dangerInk}>
                  {bannerError}
                </AppText>
              </View>
            ) : null}

            <HeroStatusCard
              overview={overview}
              onOpenHubSheet={() => setDeviceSheet("hub")}
              onOpenBandSheet={() => setDeviceSheet("band")}
            />

            <DevicesCompanionPanel
              overview={overview}
              onSpeakClick={() => setSpeakOpen(true)}
              onOpenHubSheet={() => setDeviceSheet("hub")}
              onManageBands={() => setDeviceSheet("band")}
            />

            <TodayScheduleGlanceCard
              schedules={schedules}
              timezone={overview.household.timezone}
              onToggleComplete={handleToggleScheduleComplete}
            />
          </View>
        )}
      </ScrollView>

      <QuickSpeakModal
        visible={speakOpen}
        householdId={activeHouseholdId ?? 0}
        hubId={overview?.hub?.id ?? null}
        voices={voices}
        quickVoices={overview?.quick_voices}
        onVoicesChanged={refreshVoices}
        onClose={() => setSpeakOpen(false)}
      />

      <DeviceControlModals
        activeSheet={deviceSheet}
        setActiveSheet={setDeviceSheet}
        householdId={activeHouseholdId}
        timezone={overview?.household.timezone ?? "Asia/Ho_Chi_Minh"}
        hub={overview?.hub ?? null}
        bands={overview?.bands ?? []}
        elders={elders}
        onChanged={refreshHardware}
      />
    </SafeAreaView>
  );
}
