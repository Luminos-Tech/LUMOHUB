import React, { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronRight, MessageSquareHeart, Mic, Phone, ShieldAlert } from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type BinhAnDeviceSheet, DeviceControlModals } from "@/features/binh-an/DeviceControlModals";
import { DevicesCompanionPanel } from "@/features/binh-an/DevicesCompanionPanel";
import { HeroStatusCard } from "@/features/binh-an/HeroStatusCard";
import { NoHouseholdCard } from "@/features/binh-an/NoHouseholdCard";
import { QuickSpeakModal } from "@/features/binh-an/QuickSpeakModal";
import { TodayScheduleGlanceCard } from "@/features/binh-an/TodayScheduleGlanceCard";
import { NearFieldBandBanner } from "@/features/thiet-bi/NearFieldBandBanner";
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
  const setActiveHousehold = useFamilyStore((s) => s.setActiveHousehold);

  const [refreshing, setRefreshing] = useState(false);
  const [speakOpen, setSpeakOpen] = useState(false);
  const [deviceSheet, setDeviceSheet] = useState<BinhAnDeviceSheet>(null);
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

  const callableElders = elders.filter((e) => Boolean(e.phone?.trim())).slice(0, 2);
  const currentHh = households.find((h) => h.id === activeHouseholdId);
  const neighborPhone = currentHh?.neighbor_phone?.trim();
  const neighborName = currentHh?.neighbor_name?.trim() || "hàng xóm";
  const hubStale = overview?.hub
    ? !overview.hub.is_online || isHubHeartbeatStale(overview.hub.last_heartbeat_at)
    : false;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 48, gap: 14 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={colors.accentInk} />
        }
      >
        <MobileTopBar
          title={user?.full_name ? `Xin chào, ${user.full_name}` : "Tổng quan Bình An"}
          subtitle={overview?.household.name ?? "LUMO Gia Đình"}
        />

        <OfflineDegradedBanner suppressHubOffline />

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
                    backgroundColor: selected ? colors.accentSoft : colors.bgMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AppText variant="label" color={selected ? colors.accentInk : colors.textSecondary}>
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
              onOpenHubSheet={() => setDeviceSheet("hub")}
              onOpenBandSheet={() => setDeviceSheet("band")}
            />

            <View style={{ gap: 10 }}>
              <TouchButton
                size="lg"
                fullWidth
                disabled={!overview.hub}
                icon={<MessageSquareHeart size={20} color={colors.onAccent} />}
                onPress={() => setSpeakOpen(true)}
              >
                Gửi lời hỏi thăm về Hub
              </TouchButton>

              {callableElders.length > 0 ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {callableElders.map((el) => (
                    <TouchButton
                      key={el.id}
                      variant="secondary"
                      style={{ flex: 1 }}
                      icon={<Phone size={16} color={colors.accentInk} />}
                      onPress={() => void Linking.openURL(`tel:${el.phone?.trim().replace(/\s+/g, "")}`).catch(() => {})}
                    >
                      Gọi {el.display_name}
                    </TouchButton>
                  ))}
                </View>
              ) : null}

              {hubStale && neighborPhone ? (
                <TouchButton
                  variant="secondary"
                  fullWidth
                  style={{ borderColor: colors.warn, backgroundColor: colors.warnSoft }}
                  icon={<ShieldAlert size={16} color={colors.warnInk} />}
                  onPress={() => void Linking.openURL(`tel:${neighborPhone.replace(/\s+/g, "")}`).catch(() => {})}
                >
                  <AppText variant="label" color={colors.warnInk}>Nhờ {neighborName} kiểm tra</AppText>
                </TouchButton>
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
                  <View style={{ width: 38, height: 38, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
                    <Mic size={18} color={colors.accentInk} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="label">Lời nhắn giọng gia đình</AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {voices.length > 0 ? `Đã thu ${voices.length}/4 lời nhắn sẵn sàng phát` : "Chạm để thu câu hỏi thăm đầu tiên"}
                    </AppText>
                  </View>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <AppText variant="num" color={colors.accentInk}>{voices.length}/4</AppText>
                  <ChevronRight size={16} color={colors.accentInk} />
                </View>
              </Pressable>
            </SurfaceCard>
          </View>
        )}
      </ScrollView>

      <QuickSpeakModal visible={speakOpen} hubId={overview?.hub?.id ?? null} voices={voices} onClose={() => setSpeakOpen(false)} />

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
