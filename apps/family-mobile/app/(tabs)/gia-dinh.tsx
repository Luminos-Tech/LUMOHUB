import React, { useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { MapPin, MoonStar, PhoneCall, ShieldAlert, Users, X } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { SafetyIncidentTimelineCard } from "@/features/gia-dinh/SafetyIncidentTimelineCard";
import { EldersSection } from "@/features/thiet-bi/EldersSection";
import { FamilyAccessCard } from "@/features/thiet-bi/FamilyAccessCard";
import { MobilePushCard } from "@/features/thiet-bi/MobilePushCard";
import { SettingsMenuGroup } from "@/features/thiet-bi/SettingsMenuGroup";
import { useFamilyStore } from "@/store/family-store";

type FamilySheet = "elders" | "access" | null;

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

  const currentHh = households.find((h) => h.id === activeHouseholdId);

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

  const sheetTitle = activeSheet === "elders" ? "Hồ sơ Ba Mẹ" : "Quy tắc nhà & Liên hệ khẩn cấp";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 48, gap: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={colors.accentInk} />}
      >
        <MobileTopBar title="Gia đình" subtitle="Hồ sơ Ba Mẹ, thành viên, giờ yên tĩnh & nhật ký" />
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
          <View style={{ gap: 16 }}>
            <SettingsMenuGroup
              title="Thành viên & Quy tắc ngôi nhà"
              items={[
                {
                  key: "elders",
                  icon: <Users size={18} color={colors.accentInk} />,
                  title: `Hồ sơ Ba Mẹ (${elders.length})`,
                  subtitle: eldersSubtitle,
                  onPress: () => setActiveSheet("elders"),
                },
                {
                  key: "access",
                  icon: <MoonStar size={18} color={colors.accentInk} />,
                  title: "Giờ yên tĩnh, Địa chỉ & Mã mời",
                  subtitle: "Đổi khung giờ nghỉ ban đêm, địa chỉ nhà, hàng xóm hỗ trợ hoặc mời người thân",
                  onPress: () => setActiveSheet("access"),
                },
              ]}
            />

            <SurfaceCard style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <ShieldAlert size={18} color={colors.warnInk} />
                <AppText variant="h2">Hỗ trợ khẩn cấp & Địa chỉ nhà</AppText>
              </View>
              <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <MapPin size={14} color={colors.accentInk} />
                  <AppText variant="caption">Địa chỉ nhà ba mẹ</AppText>
                </View>
                <AppText variant="label">{currentHh?.address?.trim() || "Chưa lưu địa chỉ nhà"}</AppText>
              </View>
              <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="caption">Hàng xóm hỗ trợ</AppText>
                  <AppText variant="label">
                    {currentHh?.neighbor_name || currentHh?.neighbor_phone
                      ? `${currentHh.neighbor_name || "Hàng xóm"}${currentHh.neighbor_phone ? ` · ${currentHh.neighbor_phone}` : ""}`
                      : "Chưa lưu SĐT hàng xóm"}
                  </AppText>
                </View>
                {currentHh?.neighbor_phone ? (
                  <TouchButton
                    size="sm"
                    icon={<PhoneCall size={14} color={colors.onAccent} />}
                    onPress={() =>
                      void Linking.openURL(`tel:${currentHh.neighbor_phone?.trim().replace(/\s+/g, "")}`).catch(() => {})
                    }
                  >
                    Gọi
                  </TouchButton>
                ) : null}
              </View>
              <TouchButton variant="secondary" onPress={() => setActiveSheet("access")}>
                Cập nhật địa chỉ & hàng xóm
              </TouchButton>
            </SurfaceCard>

            <SafetyIncidentTimelineCard incidents={incidents} timezone={overview?.household.timezone ?? "Asia/Ho_Chi_Minh"} />
            <MobilePushCard />
          </View>
        )}
      </ScrollView>

      <Modal visible={activeSheet !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setActiveSheet(null)}>
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface }}>
            <AppText variant="h2" style={{ flex: 1 }} numberOfLines={1}>{sheetTitle}</AppText>
            <TouchButton variant="ghost" accessibilityLabel="Đóng mục gia đình" icon={<X size={18} color={colors.text} />} onPress={() => setActiveSheet(null)}>Đóng</TouchButton>
          </View>

          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 36, gap: 12 }}>
              {activeHouseholdId !== null && activeSheet === "elders" ? (
                <SurfaceCard style={{ gap: 12 }}>
                  <EldersSection householdId={activeHouseholdId} elders={elders} busy={eldersBusy} setBusy={setEldersBusy} onChanged={handleRefresh} onFeedback={setEldersFeedback} />
                  {eldersFeedback ? (
                    <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: eldersFeedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 10 }}>
                      <AppText variant="caption" color={eldersFeedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{eldersFeedback.msg}</AppText>
                    </View>
                  ) : null}
                </SurfaceCard>
              ) : null}

              {activeHouseholdId !== null && activeSheet === "access" ? (
                <FamilyAccessCard householdId={activeHouseholdId} onChanged={bootstrap} />
              ) : null}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
