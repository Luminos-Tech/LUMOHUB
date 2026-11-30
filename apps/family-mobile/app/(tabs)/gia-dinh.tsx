import React, { useState } from "react";
import { Image, Modal, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronRight, MoonStar, Users, X } from "lucide-react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { SafetyIncidentTimelineCard } from "@/features/gia-dinh/SafetyIncidentTimelineCard";
import { EldersSection } from "@/features/thiet-bi/EldersSection";
import { FamilyAccessCard } from "@/features/thiet-bi/FamilyAccessCard";
import { MobilePushCard } from "@/features/thiet-bi/MobilePushCard";
import { SettingsMenuGroup } from "@/features/thiet-bi/SettingsMenuGroup";
import { useFamilyStore } from "@/store/family-store";

type FamilySheet = "elders" | "access" | null;

export default function GiaDinhScreen() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const incidents = useFamilyStore((s) => s.incidents);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);
  const refreshElders = useFamilyStore((s) => s.refreshElders);
  const refreshIncidents = useFamilyStore((s) => s.refreshIncidents);

  const [refreshing, setRefreshing] = useState(false);
  const [activeSheet, setActiveSheet] = useState<FamilySheet>(null);
  const [eldersBusy, setEldersBusy] = useState(false);
  const [eldersFeedback, setEldersFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(
    null
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshOverview(), refreshElders(), refreshIncidents()]);
    } finally {
      setRefreshing(false);
    }
  };

  const eldersSubtitle =
    elders.length > 0
      ? elders.map((e) => (e.phone ? `${e.display_name} (${e.phone})` : e.display_name)).join(" · ")
      : "Chưa lưu tên và số điện thoại ba mẹ";

  const sheetTitle =
    activeSheet === "elders" ? "Hồ sơ Ba Mẹ" : "Giờ yên tĩnh & Mã mời gia đình";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={LUMO_COLORS.accent}
          />
        }
      >
        <MobileTopBar
          title="Gia đình"
          subtitle="Hồ sơ Ba Mẹ, thành viên, giờ yên tĩnh & nhật ký"
        />
        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={3} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<Users size={26} color={LUMO_COLORS.accent} />}
            title="Chưa có ngôi nhà trong tài khoản"
            description="Hãy tạo ngôi nhà mới hoặc nhập mã mời gia đình tại mục Bình An trước."
            ctaLabel="Về mục Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 16 }}>
            <SettingsMenuGroup
              title="Thành viên & Quy tắc ngôi nhà"
              items={[
                {
                  key: "elders",
                  icon: <Users size={18} color={LUMO_COLORS.accent} />,
                  title: `Hồ sơ Ba Mẹ (${elders.length})`,
                  subtitle: eldersSubtitle,
                  onPress: () => setActiveSheet("elders"),
                },
                {
                  key: "access",
                  icon: <MoonStar size={18} color={LUMO_COLORS.accent} />,
                  title: "Giờ yên tĩnh & Mã mời",
                  subtitle: "Đổi khung giờ nghỉ ban đêm, hàng xóm hỗ trợ hoặc mời người thân",
                  onPress: () => setActiveSheet("access"),
                },
              ]}
            />

            <SafetyIncidentTimelineCard
              incidents={incidents}
              timezone={overview?.household.timezone ?? "Asia/Ho_Chi_Minh"}
            />

            <MobilePushCard />

            <SurfaceCard style={{ gap: 10 }}>
              <Image
                source={require("../../assets/images/set-flatlay.webp")}
                accessibilityLabel="Bộ thiết bị LUMO Hub v2 cùng vòng tay và dây chuyền LUMO Band v2"
                style={{
                  width: "100%",
                  height: 150,
                  borderRadius: LUMO_RADIUS.subcard,
                  borderWidth: 1,
                  borderColor: LUMO_COLORS.border,
                  backgroundColor: LUMO_COLORS.surfaceElevated,
                }}
                resizeMode="cover"
              />
              <AppText variant="h2">Bộ thiết bị LUMO tại nhà</AppText>
              <AppText variant="secondary">
                Theo dõi pin dự phòng, công tắc mic và ghép nối Hub/Band ngay tại mục Bình An.
              </AppText>
              <TouchButton
                variant="secondary"
                icon={<ChevronRight size={16} color={LUMO_COLORS.accent} />}
                onPress={() => router.push("/(tabs)/binh-an")}
              >
                Xem pin & thiết bị ở Bình An
              </TouchButton>
            </SurfaceCard>
          </View>
        )}
      </ScrollView>

      <Modal
        visible={activeSheet !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setActiveSheet(null)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 18,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: LUMO_COLORS.border,
              backgroundColor: LUMO_COLORS.surface,
            }}
          >
            <AppText variant="h2">{sheetTitle}</AppText>
            <TouchButton
              variant="ghost"
              accessibilityLabel="Đóng mục gia đình"
              icon={<X size={18} color={LUMO_COLORS.text} />}
              onPress={() => setActiveSheet(null)}
            >
              Đóng
            </TouchButton>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36, gap: 12 }}>
            {activeHouseholdId !== null && activeSheet === "elders" ? (
              <SurfaceCard style={{ gap: 12 }}>
                <EldersSection
                  householdId={activeHouseholdId}
                  elders={elders}
                  busy={eldersBusy}
                  setBusy={setEldersBusy}
                  onChanged={handleRefresh}
                  onFeedback={setEldersFeedback}
                />
                {eldersFeedback ? (
                  <View
                    style={{
                      borderRadius: LUMO_RADIUS.subcard,
                      backgroundColor:
                        eldersFeedback.type === "ok"
                          ? LUMO_COLORS.safeSoft
                          : LUMO_COLORS.dangerSoft,
                      padding: 10,
                    }}
                  >
                    <AppText
                      variant="caption"
                      color={eldersFeedback.type === "ok" ? LUMO_COLORS.safe : LUMO_COLORS.danger}
                    >
                      {eldersFeedback.msg}
                    </AppText>
                  </View>
                ) : null}
              </SurfaceCard>
            ) : null}

            {activeHouseholdId !== null && activeSheet === "access" ? (
              <FamilyAccessCard householdId={activeHouseholdId} onChanged={bootstrap} />
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
