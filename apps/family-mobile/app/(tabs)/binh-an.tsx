import React, { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MessageSquareHeart, Phone } from "lucide-react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { TouchButton } from "@/components/ui/TouchButton";
import { BandsSummaryCard } from "@/features/binh-an/BandsSummaryCard";
import { HeroStatusCard } from "@/features/binh-an/HeroStatusCard";
import { HomeHardwareGlanceCard } from "@/features/binh-an/HomeHardwareGlanceCard";
import { NoHouseholdCard } from "@/features/binh-an/NoHouseholdCard";
import { QuickSpeakModal } from "@/features/binh-an/QuickSpeakModal";
import { TodayScheduleGlanceCard } from "@/features/binh-an/TodayScheduleGlanceCard";
import { useFamilyStore } from "@/store/family-store";

export default function BinhAnScreen() {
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
  const setActiveHousehold = useFamilyStore((s) => s.setActiveHousehold);

  const [refreshing, setRefreshing] = useState(false);
  const [speakOpen, setSpeakOpen] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await bootstrap();
    } finally {
      setRefreshing(false);
    }
  }, [bootstrap]);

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
            <HeroStatusCard overview={overview} />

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

            <BandsSummaryCard bands={overview.bands} />
            <HomeHardwareGlanceCard overview={overview} voices={voices} />
            <TodayScheduleGlanceCard schedules={schedules} />
          </View>
        )}
      </ScrollView>

      <QuickSpeakModal
        visible={speakOpen}
        hubId={overview?.hub?.id ?? null}
        voices={voices}
        onClose={() => setSpeakOpen(false)}
      />
    </SafeAreaView>
  );
}
