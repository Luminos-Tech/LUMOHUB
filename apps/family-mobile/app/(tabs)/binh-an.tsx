import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Check, ChevronRight, Mic, Volume2 } from "lucide-react-native";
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
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [refreshing, setRefreshing] = useState(false);
  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<BinhAnDeviceSheet>(null);
  const [quickBusyId, setQuickBusyId] = useState<number | null>(null);
  const [sentVoiceId, setSentVoiceId] = useState<number | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const sentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
  }, []);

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
        <OfflineDegradedBanner />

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

            <TodayScheduleGlanceCard schedules={schedules} />

            <SurfaceCard style={{ padding: 15, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flex: 1, minWidth: 0 }}>
                  <Mic size={16} color={colors.warmInk} />
                  <AppText variant="h2" numberOfLines={1}>Lời nhắn</AppText>
                  <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"] }}>
                    {voices.length}/4
                  </AppText>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Quản lý lời nhắn"
                  hitSlop={8}
                  onPress={() => router.push("/(tabs)/loi-nhan")}
                  style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
                >
                  <ChevronRight size={18} color={colors.textMuted} />
                </Pressable>
              </View>

              {voices.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Chưa có bản thu nào.
                </AppText>
              ) : null}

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
                      {sentVoiceId === v.id ? (
                        <Check size={14} color={colors.safeInk} />
                      ) : (
                        <Volume2 size={14} color={colors.warmInk} />
                      )}
                      <AppText variant="caption" numberOfLines={1} style={{ fontFamily: "BeVietnamPro_600SemiBold", color: colors.warmInk, flexShrink: 1 }}>
                        {quickBusyId === v.id ? "Đang gửi..." : v.title}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {voiceError ? (
                <AppText variant="caption" color={colors.dangerInk}>
                  {voiceError}
                </AppText>
              ) : null}
            </SurfaceCard>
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
