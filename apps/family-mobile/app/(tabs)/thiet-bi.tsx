import React, { useState } from "react";
import { Modal, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Cpu, MoonStar, Radio, Watch, X } from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_COLORS } from "@lumohub/family-shared";
import { BleProvisionModal } from "@/components/ble/BleProvisionModal";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { type QrScanMode, QrScannerModal } from "@/components/scanner/QrScannerModal";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { TouchButton } from "@/components/ui/TouchButton";
import { BandManagerCard } from "@/features/thiet-bi/BandManagerCard";
import { FamilyAccessCard } from "@/features/thiet-bi/FamilyAccessCard";
import { HubDeviceCard } from "@/features/thiet-bi/HubDeviceCard";
import { MobilePushCard } from "@/features/thiet-bi/MobilePushCard";
import { SettingsMenuGroup } from "@/features/thiet-bi/SettingsMenuGroup";
import { useFamilyStore } from "@/store/family-store";

type DeviceSheet = "hub" | "band" | "access" | null;

export default function ThietBiScreen() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);
  const refreshElders = useFamilyStore((s) => s.refreshElders);

  const [refreshing, setRefreshing] = useState(false);
  const [activeSheet, setActiveSheet] = useState<DeviceSheet>(null);
  const [returnSheet, setReturnSheet] = useState<DeviceSheet>(null);
  const [scannerMode, setScannerMode] = useState<QrScanMode | null>(null);
  const [bleVisible, setBleVisible] = useState(false);
  const [bleDefaultSerial, setBleDefaultSerial] = useState("");
  const [scannedHub, setScannedHub] = useState<{ serial_code: string; claim_pin: string } | null>(null);
  const [scannedBandMac, setScannedBandMac] = useState<string | undefined>(undefined);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshOverview(), refreshElders()]);
    } finally {
      setRefreshing(false);
    }
  };

  const hub = overview?.hub ?? null;
  const bands = overview?.bands ?? [];
  const hubOnline = hub ? hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at) : false;

  const sheetTitle =
    activeSheet === "hub"
      ? "Cài đặt LUMO Hub v2"
      : activeSheet === "band"
        ? "LUMO Band v2 & Ba Mẹ"
        : "Giờ yên tĩnh & Mã mời";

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
          title="Thiết bị & Nhà"
          subtitle="Quản lý Hub, vòng đeo, Ba Mẹ và cảnh báo"
        />
        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={3} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<Cpu size={26} color={LUMO_COLORS.accent} />}
            title="Chưa có ngôi nhà để cài thiết bị"
            description="Tạo ngôi nhà ở mục Bình An trước khi quét QR ghép nối LUMO Hub v2."
            ctaLabel="Về mục Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 16 }}>
            <SettingsMenuGroup
              title="Thiết bị & Ba Mẹ"
              items={[
                {
                  key: "hub",
                  icon: <Radio size={18} color={LUMO_COLORS.accent} />,
                  title: "LUMO Hub v2",
                  badgeTone: hub ? (hubOnline ? "safe" : "offline") : "offline",
                  badgeLabel: hub ? (hubOnline ? "Trực tuyến" : "Ngoại tuyến") : "Chưa ghép nối",
                  subtitle: hub
                    ? `${hub.serial_code} · ${hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"} · Loa & đèn`
                    : "Chạm để quét QR hoặc nhập serial ghép nối",
                  onPress: () => setActiveSheet("hub"),
                },
                {
                  key: "band",
                  icon: <Watch size={18} color={LUMO_COLORS.accent} />,
                  title: "Vòng đeo LUMO Band & Ba Mẹ",
                  badgeTone: bands.length > 0 ? "safe" : "offline",
                  badgeLabel: bands.length > 0 ? `${bands.length} vòng` : "Chưa có",
                  subtitle:
                    bands.length > 0
                      ? `${bands[0]?.elder_name ?? "Vòng đeo"} (Pin ${bands[0]?.battery_pct ?? "--"}%) · ${elders.length} hồ sơ Ba Mẹ`
                      : `${elders.length} hồ sơ Ba Mẹ · Chạm để thêm vòng đeo`,
                  onPress: () => setActiveSheet("band"),
                },
              ]}
            />

            <SettingsMenuGroup
              title="Gia đình & Giờ yên tĩnh"
              items={[
                {
                  key: "access",
                  icon: <MoonStar size={18} color={LUMO_COLORS.accent} />,
                  title: "Giờ yên tĩnh & Mã mời",
                  subtitle: "Đổi khung giờ yên tĩnh ban đêm hoặc mời người thân vào nhà",
                  onPress: () => setActiveSheet("access"),
                },
              ]}
            />

            <MobilePushCard />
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
              accessibilityLabel="Đóng cài đặt"
              icon={<X size={18} color={LUMO_COLORS.text} />}
              onPress={() => setActiveSheet(null)}
            >
              Đóng
            </TouchButton>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36 }}>
            {activeHouseholdId !== null && activeSheet === "hub" ? (
              <HubDeviceCard
                householdId={activeHouseholdId}
                timezone={overview?.household.timezone ?? "Asia/Ho_Chi_Minh"}
                hub={hub}
                scannedSerial={scannedHub?.serial_code}
                scannedPin={scannedHub?.claim_pin}
                onChanged={handleRefresh}
                onOpenHubScanner={() => {
                  setReturnSheet("hub");
                  setActiveSheet(null);
                  setScannerMode("hub");
                }}
                onOpenBleProvision={(serial) => {
                  setReturnSheet("hub");
                  setActiveSheet(null);
                  setBleDefaultSerial(serial || hub?.serial_code || "");
                  setBleVisible(true);
                }}
              />
            ) : null}

            {activeHouseholdId !== null && activeSheet === "band" ? (
              <BandManagerCard
                householdId={activeHouseholdId}
                hubId={hub?.id ?? null}
                bands={bands}
                elders={elders}
                scannedMac={scannedBandMac}
                onChanged={handleRefresh}
                onOpenBandScanner={() => {
                  setReturnSheet("band");
                  setActiveSheet(null);
                  setScannerMode("band");
                }}
              />
            ) : null}

            {activeHouseholdId !== null && activeSheet === "access" ? (
              <FamilyAccessCard householdId={activeHouseholdId} onChanged={bootstrap} />
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <QrScannerModal
        visible={scannerMode !== null}
        mode={scannerMode ?? "hub"}
        onClose={() => {
          setScannerMode(null);
          if (returnSheet) setActiveSheet(returnSheet);
          setReturnSheet(null);
        }}
        onScannedHub={(data) => setScannedHub(data)}
        onScannedBand={(mac) => setScannedBandMac(mac)}
      />

      <BleProvisionModal
        visible={bleVisible}
        defaultSerial={bleDefaultSerial}
        onClose={() => {
          setBleVisible(false);
          if (returnSheet) setActiveSheet(returnSheet);
          setReturnSheet(null);
        }}
      />
    </SafeAreaView>
  );
}
