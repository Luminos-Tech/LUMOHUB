import React, { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronRight, MessageSquareHeart, Mic, Phone } from "lucide-react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import {
  type BinhAnDeviceSheet,
  DeviceControlModals,
} from "@/features/binh-an/DeviceControlModals";
import { DevicesCompanionPanel } from "@/features/binh-an/DevicesCompanionPanel";
import { HeroStatusCard } from "@/features/binh-an/HeroStatusCard";
import { NoHouseholdCard } from "@/features/binh-an/NoHouseholdCard";
import { QuickSpeakModal } from "@/features/binh-an/QuickSpeakModal";
import { TodayScheduleGlanceCard } from "@/features/binh-an/TodayScheduleGlanceCard";
import { NearFieldBandBanner } from "@/features/thiet-bi/NearFieldBandBanner";
import { useFamilyStore } from "@/store/family-store";

export default function BinhAnScreen() {
  const router = useRouter();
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
  const setActiveHousehold = useFamilyStore((s) => s.setActiveHousehold);

  const [refreshing, setRefreshing] = useState(false);
  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<BinhAnDeviceSheet>(null);
  const [bannerFeedback, setBannerFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(
    null
  );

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

  const callableElders = elders.filter((e) => Boolean(e.phone?.trim())).slice(0, 2);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={LUMO_COLORS.accent}
          />
        }
      >
        <MobileTopBar
          title={user?.full_name ? `Xin chào, ${user.full_name}` : "Tổng quan Bình An"}
          subtitle={overview?.household.name ?? "LUMO Gia Đình"}
        />

        <OfflineDegradedBanner />

        {households.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {households.map((hh) => {
              if (hh.id === undefined) return null;
              const selected = hh.id === activeHouseholdId;
              return (
                <Pressable
                  key={hh.id}
                  accessibilityRole="button"
                  onPress={() => void setActiveHousehold(hh.id as number)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 14,
                    borderRadius: LUMO_RADIUS.pill,
                    borderWidth: 1,
                    borderColor: selected ? LUMO_COLORS.accent : LUMO_COLORS.border,
                    backgroundColor: selected ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AppText variant="label" color={selected ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                    {hh.name}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {loadingBootstrap ? (
          <SkeletonList rows={3} />
        ) : errorMessage && !overview && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <NoHouseholdCard onDone={bootstrap} />
        ) : !overview ? (
          loadingOverview ? (
            <SkeletonList rows={3} />
          ) : (
            <ErrorStateCard
              message={errorMessage ?? "Chưa thể tải trạng thái ngôi nhà."}
              onRetry={() => void refreshOverview()}
              retrying={loadingOverview}
            />
          )
        ) : (
          <View style={{ gap: 14 }}>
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
                  backgroundColor:
                    bannerFeedback.type === "ok" ? LUMO_COLORS.safeSoft : LUMO_COLORS.dangerSoft,
                  padding: 10,
                }}
              >
                <AppText
                  variant="caption"
                  color={bannerFeedback.type === "ok" ? LUMO_COLORS.safe : LUMO_COLORS.danger}
                >
                  {bannerFeedback.msg}
                </AppText>
              </View>
            ) : null}

            <HeroStatusCard overview={overview} onOpenHubSheet={() => setDeviceSheet("hub")} />

            <View style={{ gap: 10 }}>
              <TouchButton
                size="lg"
                fullWidth
                disabled={!overview.hub}
                icon={<MessageSquareHeart size={20} color={LUMO_COLORS.surface} />}
                onPress={() => setSpeakOpen(true)}
              >
                Gửi lời hỏi thăm về Loa Hub
              </TouchButton>

              {callableElders.length > 0 ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {callableElders.map((el) => (
                    <TouchButton
                      key={el.id}
                      variant="secondary"
                      style={{ flex: 1 }}
                      icon={<Phone size={16} color={LUMO_COLORS.accent} />}
                      onPress={() => void Linking.openURL(`tel:${el.phone?.trim()}`)}
                    >
                      Gọi {el.display_name}
                    </TouchButton>
                  ))}
                </View>
              ) : null}
            </View>

            <DevicesCompanionPanel
              overview={overview}
              onOpenHubSheet={() => setDeviceSheet("hub")}
              onManageBands={() => setDeviceSheet("band")}
              onHardwareChanged={refreshHardware}
            />

            <TodayScheduleGlanceCard schedules={schedules} />

            <SurfaceCard style={{ padding: 14 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/(tabs)/loi-nhan")}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <View style={{ width: 38, height: 38, borderRadius: LUMO_RADIUS.subcard, backgroundColor: LUMO_COLORS.accentSoft, alignItems: "center", justifyContent: "center" }}>
                    <Mic size={18} color={LUMO_COLORS.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="label">Lời nhắn giọng gia đình</AppText>
                    <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
                      {voices.length > 0 ? `Đã thu ${voices.length}/4 ô sẵn sàng phát` : "Chạm để thu câu hỏi thăm đầu tiên"}
                    </AppText>
                  </View>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <AppText variant="num" color={LUMO_COLORS.accent}>{voices.length}/4</AppText>
                  <ChevronRight size={16} color={LUMO_COLORS.accent} />
                </View>
              </Pressable>
            </SurfaceCard>
          </View>
        )}
      </ScrollView>

      <QuickSpeakModal
        visible={speakOpen}
        hubId={overview?.hub?.id ?? null}
        voices={voices}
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
