import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronRight, Mic, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonHero } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { type BinhAnDeviceSheet, DeviceControlModals } from "@/features/binh-an/DeviceControlModals";
import { DevicesCompanionPanel } from "@/features/binh-an/DevicesCompanionPanel";
import { HeroStatusCard } from "@/features/binh-an/HeroStatusCard";
import { NoHouseholdCard } from "@/features/binh-an/NoHouseholdCard";
import { QuickShortcutsStrip } from "@/features/binh-an/QuickShortcutsStrip";
import { QuickSpeakModal } from "@/features/binh-an/QuickSpeakModal";
import { TodayScheduleGlanceCard } from "@/features/binh-an/TodayScheduleGlanceCard";
import { NearFieldBandBanner } from "@/features/thiet-bi/NearFieldBandBanner";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

export default function BinhAnScreen() {
  const router = useRouter();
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

  const [refreshing, setRefreshing] = useState(false);
  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<BinhAnDeviceSheet>(null);
  const [quickBusyId, setQuickBusyId] = useState<number | null>(null);
  const [voiceFeedback, setVoiceFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [bannerFeedback, setBannerFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await bootstrap();
    } finally {
      setRefreshing(false);
    }
  }, [bootstrap]);

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

  const handleQuickVoicePlay = async (voiceId: number) => {
    if (!overview?.hub) return;
    setQuickBusyId(voiceId);
    setVoiceFeedback(null);
    try {
      await apiClient.speakNow(overview.hub.id, {
        mode: "voice_slot",
        text: null,
        voice_message_id: voiceId,
        override_quiet_hours: false,
      });
      setVoiceFeedback({ type: "ok", msg: "Đã gửi lời nhắn gia đình tới LUMO Hub." });
    } catch (err) {
      setVoiceFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa thể phát lời nhắn lúc này.",
      });
    } finally {
      setQuickBusyId(null);
    }
  };

  const currentHh = households.find((h) => h.id === activeHouseholdId);
  const neighborPhone = currentHh?.neighbor_phone?.trim();
  const neighborName = currentHh?.neighbor_name?.trim() || "hàng xóm";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar
        title={user?.full_name ? `Xin chào, ${user.full_name}` : "LUMO Gia Đình"}
        subtitle={overview?.household.name ?? "An tâm mỗi ngày"}
      />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 12 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={colors.accentInk} />
        }
      >
        <OfflineDegradedBanner suppressHubOffline />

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
                onFeedback={setBannerFeedback}
              />
            ) : null}

            {bannerFeedback ? (
              <View
                style={{
                  borderRadius: LUMO_RADIUS.subcard,
                  backgroundColor: bannerFeedback.type === "ok" ? colors.safeSoft : colors.dangerSoft,
                  padding: 10,
                }}
              >
                <AppText variant="caption" color={bannerFeedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
                  {bannerFeedback.msg}
                </AppText>
              </View>
            ) : null}

            <HeroStatusCard
              overview={overview}
              elders={elders}
              neighborName={neighborName}
              neighborPhone={neighborPhone}
              onSpeakClick={() => setSpeakOpen(true)}
              onOpenHubSheet={() => setDeviceSheet("hub")}
              onOpenBandSheet={() => setDeviceSheet("band")}
            />

            <QuickShortcutsStrip
              voicesCount={voices.length}
              enabledSchedules={schedules.filter((s) => s.is_enabled).length}
              bandsCount={overview.bands.length}
              eldersCount={elders.length}
              onOpenBandSheet={() => setDeviceSheet("band")}
            />

            <DevicesCompanionPanel
              overview={overview}
              onOpenHubSheet={() => setDeviceSheet("hub")}
              onManageBands={() => setDeviceSheet("band")}
              onHardwareChanged={refreshHardware}
            />

            <TodayScheduleGlanceCard schedules={schedules} />

            <SurfaceCard style={{ padding: 15, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                  <View style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Mic size={16} color={colors.warmInk} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="label" numberOfLines={1}>Lời nhắn ({voices.length}/4)</AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {voices.length > 0 ? "Bấm để phát nhanh" : "Chưa có bản thu"}
                    </AppText>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={() => router.push("/(tabs)/loi-nhan")}
                  style={{ minHeight: 38, flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 0 }}
                >
                  <AppText variant="label" color={colors.warmInk} style={{ fontSize: 13 }}>Quản lý</AppText>
                  <ChevronRight size={15} color={colors.warmInk} />
                </Pressable>
              </View>

              {voices.length > 0 && overview.hub ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {voices.map((v) => (
                    <Pressable
                      key={v.id}
                      accessibilityRole="button"
                      disabled={quickBusyId !== null}
                      onPress={() => void handleQuickVoicePlay(v.id)}
                      style={{
                        minHeight: 38,
                        maxWidth: "100%",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        borderRadius: LUMO_RADIUS.pill,
                        backgroundColor: colors.warmSoft,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        opacity: quickBusyId !== null && quickBusyId !== v.id ? 0.55 : 1,
                      }}
                    >
                      <Volume2 size={14} color={colors.warmInk} />
                      <AppText variant="caption" numberOfLines={1} style={{ fontFamily: "BeVietnamPro_600SemiBold", color: colors.warmInk, flexShrink: 1 }}>
                        {quickBusyId === v.id ? "Đang gửi..." : v.title}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {voiceFeedback ? (
                <AppText variant="caption" color={voiceFeedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
                  {voiceFeedback.msg}
                </AppText>
              ) : null}
            </SurfaceCard>
          </View>
        )}
      </ScrollView>

      <QuickSpeakModal
        visible={speakOpen}
        hubId={overview?.hub?.id ?? null}
        voices={voices}
        quickVoices={overview?.quick_voices}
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
