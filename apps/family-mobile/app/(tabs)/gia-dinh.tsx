import React, { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { UserPlus, Users } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useLumoTheme } from "@/context/ThemeContext";
import { EldersRosterCard } from "@/features/gia-dinh/EldersRosterCard";
import { EmergencyContactsCard } from "@/features/gia-dinh/EmergencyContactsCard";
import { FamilyHeroSummary } from "@/features/gia-dinh/FamilyHeroSummary";
import { SafetyIncidentTimelineCard } from "@/features/gia-dinh/SafetyIncidentTimelineCard";
import { EldersSection } from "@/features/thiet-bi/EldersSection";
import { InviteShareSheetContent } from "@/features/thiet-bi/InviteShareSheetContent";
import { MobilePushCard } from "@/features/thiet-bi/MobilePushCard";
import { QuietHoursSheetContent } from "@/features/thiet-bi/QuietHoursSheetContent";
import { SettingsMenuGroup } from "@/features/thiet-bi/SettingsMenuGroup";
import { useFamilyStore } from "@/store/family-store";

type FamilySheet = "elders" | "quiet" | "invite" | null;

export default function GiaDinhScreen() {
  const router = useRouter();
  const { colors } = useLumoTheme();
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
  const [eldersFeedback, setEldersFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const currentHh = households.find((h) => h.id === activeHouseholdId) ?? null;
  const tz = overview?.household.timezone ?? currentHh?.timezone ?? "Asia/Ho_Chi_Minh";

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshOverview(), refreshElders(), refreshIncidents()]);
    } finally {
      setRefreshing(false);
    }
  };

  const sheetTitle =
    activeSheet === "elders"
      ? "Hồ sơ Ba Mẹ"
      : activeSheet === "quiet"
        ? "Giờ yên tĩnh & Liên hệ khẩn cấp"
        : "Mời anh chị em & Nhà khác";

  const sheetSubtitle =
    activeSheet === "elders"
      ? "Lưu SĐT và mức độ vận động để cả nhà gọi nhanh khi cần"
      : activeSheet === "quiet"
        ? "Khung giờ nghỉ ban đêm, địa chỉ và hàng xóm tin cậy"
        : "Mã mời 6 số / QR (15 phút) hoặc nhập mã tham gia nhà";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <MobileTopBar title="Gia đình" subtitle="Hồ sơ Ba Mẹ, thành viên, giờ yên tĩnh & nhật ký" />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={colors.accentInk} />
        }
      >
        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={3} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<Users size={26} color={colors.accentInk} />}
            title="Chưa có ngôi nhà trong tài khoản"
            description="Hãy tạo ngôi nhà mới hoặc nhập mã mời gia đình tại mục Bình An trước."
            ctaLabel="Về mục Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 14 }}>
            <FamilyHeroSummary
              householdName={currentHh?.name ?? overview?.household.name ?? "Gia đình"}
              hub={overview?.hub ?? null}
              bandsCount={overview?.bands.length ?? 0}
              eldersCount={elders.length}
              timezone={tz}
            />

            <EldersRosterCard
              elders={elders}
              bands={overview?.bands ?? []}
              onManageElders={() => {
                setEldersFeedback(null);
                setActiveSheet("elders");
              }}
            />

            <EmergencyContactsCard
              household={currentHh}
              onEditContacts={() => setActiveSheet("quiet")}
              onOpenAccount={() => router.push("/tai-khoan")}
            />

            <SettingsMenuGroup
              title="Thành viên cùng theo dõi"
              items={[
                {
                  key: "invite",
                  icon: <UserPlus size={18} color={colors.accentInk} />,
                  title: "Mời anh chị em & tham gia nhà khác",
                  subtitle: "Tạo mã mời 6 số / mã QR (15 phút) hoặc nhập mã tham gia",
                  onPress: () => setActiveSheet("invite"),
                },
              ]}
            />

            <MobilePushCard />
            <SafetyIncidentTimelineCard incidents={incidents} timezone={tz} />
          </View>
        )}
      </ScrollView>

      <SettingsSheetModal
        visible={activeSheet !== null}
        title={sheetTitle}
        subtitle={sheetSubtitle}
        onClose={() => setActiveSheet(null)}
      >
        {activeHouseholdId !== null && activeSheet === "elders" ? (
          <View style={{ gap: 12 }}>
            <EldersSection
              hideTopBorder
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
                  backgroundColor: eldersFeedback.type === "ok" ? colors.safeSoft : colors.dangerSoft,
                  padding: 10,
                }}
              >
                <AppText
                  variant="caption"
                  color={eldersFeedback.type === "ok" ? colors.safeInk : colors.dangerInk}
                >
                  {eldersFeedback.msg}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        {activeHouseholdId !== null && activeSheet === "quiet" ? (
          <QuietHoursSheetContent householdId={activeHouseholdId} onChanged={bootstrap} />
        ) : null}

        {activeHouseholdId !== null && activeSheet === "invite" ? (
          <InviteShareSheetContent householdId={activeHouseholdId} onChanged={bootstrap} />
        ) : null}
      </SettingsSheetModal>
    </SafeAreaView>
  );
}