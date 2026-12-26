import React, { useCallback, useMemo, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useCameraPermissions } from "expo-camera";
import { useFocusEffect, useRouter } from "expo-router";
import { Bluetooth, QrCode } from "lucide-react-native";
import {
  LUMO_RADIUS,
  parseBandQrPayload,
  parseHubQrPayload,
  parseInviteQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { BleProvisionModal } from "@/components/ble/BleProvisionModal";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ManualPairCard } from "@/features/quet-ma/ManualPairCard";
import { PairingStatusBanner } from "@/features/quet-ma/PairingStatusBanner";
import { QrLocationGuideCard } from "@/features/quet-ma/QrLocationGuideCard";
import { QrScannerInlineCard } from "@/features/quet-ma/QrScannerInlineCard";
import { ScannedPairConfirmCard, type ScannedQrTarget } from "@/features/quet-ma/ScannedPairConfirmCard";
import { useQuetMaPairing } from "@/features/quet-ma/useQuetMaPairing";
import { NearFieldBandBanner } from "@/features/devices/NearFieldBandBanner";
import { usePullRefresh } from "@/hooks/usePullRefresh";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/stores/family-store";

export default function QuetMaScreen() {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [screenFocused, setScreenFocused] = useState(false);

  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);
  const refreshElders = useFamilyStore((s) => s.refreshElders);

  const [mobileMode, setMobileMode] = useState<"camera" | "manual">("camera");
  const [guideTab, setGuideTab] = useState<"hub" | "band">("hub");
  const [torchOn, setTorchOn] = useState(false);
  const [scanned, setScanned] = useState<ScannedQrTarget | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [elderId, setElderId] = useState<number | null>(null);
  const [bleVisible, setBleVisible] = useState(false);
  const scannedLockRef = useRef(false);


  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      scannedLockRef.current = false;
      return () => {
        setScreenFocused(false);
        setTorchOn(false);
        scannedLockRef.current = false;
      };
    }, [])
  );

  const bands = useMemo(() => overview?.bands ?? [], [overview?.bands]);
  const occupiedSlots = useMemo(() => bands.map((b) => b.slot_index), [bands]);
  const assignedElderIds = useMemo(
    () => new Set(bands.map((b) => b.elder_profile_id).filter((id): id is number => id != null)),
    [bands]
  );

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

  const { busy, bleSerial, errorMsg, setErrorMsg, claimHubPayload, handlePairBand } = useQuetMaPairing({
    activeHouseholdId,
    hubId: overview?.hub?.id ?? null,
    slotIndex,
    wearMode,
    elderId,
    refreshHardware,
    onResetScan: () => {
      scannedLockRef.current = false;
      setScanned(null);
    },
    onBandPaired: () => setElderId(null),
  });

  const handleQrRaw = useCallback(
    (raw: string) => {
      if (scanned || scannedLockRef.current) return;
      setErrorMsg(null);
      setScanError(null);
      const invite = parseInviteQrPayload(raw);
      if (invite) {
        scannedLockRef.current = true;
        Alert.alert(
          "Tham gia ngôi nhà?",
          "Dùng mã mời vừa quét để tham gia.",
          [
            { text: "Hủy", style: "cancel", onPress: () => { scannedLockRef.current = false; } },
            {
              text: "Tham gia",
              onPress: () => {
                void apiClient.joinHousehold({ invite_code: invite }).then((joined) => bootstrap(joined.id)).then(() => {
                  router.replace("/(tabs)/binh-an");
                }).catch((error) => {
                  setScanError(error instanceof ApiError ? error.message : "Chưa thể dùng mã mời này.");
                  scannedLockRef.current = false;
                });
              },
            },
          ],
          { cancelable: true, onDismiss: () => { scannedLockRef.current = false; } }
        );
        return;
      }
      if (activeHouseholdId === null) {
        setScanError("Hãy quét mã mời gia đình hoặc tạo nhà ở Bình An trước khi ghép thiết bị.");
        return;
      }
      const hubParsed = parseHubQrPayload(raw);
      if (hubParsed) {
        scannedLockRef.current = true;
        setScanned({ kind: "hub", ...hubParsed });
        return;
      }
      const bandMac = parseBandQrPayload(raw);
      if (bandMac) {
        scannedLockRef.current = true;
        setSlotIndex(occupiedSlots.includes(1) && !occupiedSlots.includes(2) ? 2 : 1);
        setElderId(null);
        setScanned({ kind: "band", ble_mac: bandMac });
        return;
      }
      setScanError("Mã QR chưa khớp thiết bị LUMO Hub hoặc LUMO Band.");
    },
    [activeHouseholdId, bootstrap, occupiedSlots, router, scanned, setErrorMsg]
  );

  const hub = overview?.hub ?? null;
  const cameraActive = screenFocused && !bleVisible && (mobileMode === "camera" || activeHouseholdId === null) && !scanned;
  const { refreshing, onRefresh } = usePullRefresh();

  const content = (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 12 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.accentInk} />
      }
    >
      {loadingBootstrap ? (
        <SkeletonList rows={3} />
      ) : errorMessage && households.length === 0 ? (
        <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
      ) : (
        <View style={{ gap: 14 }}>
          {activeHouseholdId === null ? (
            <SurfaceCard style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <QrCode size={22} color={colors.accentInk} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="label">Chưa có ngôi nhà</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Quét mã mời gia đình bên dưới hoặc tạo nhà mới tại Bình An.
                  </AppText>
                </View>
              </View>
              <TouchButton variant="secondary" size="sm" onPress={() => router.push("/(tabs)/binh-an")}>
                Về mục Bình An
              </TouchButton>
            </SurfaceCard>
          ) : (
            <PairingStatusBanner hasHub={Boolean(hub)} bandsCount={bands.length} />
          )}

          {hub ? (
            <NearFieldBandBanner hubId={hub.id} occupiedSlots={occupiedSlots} onPaired={refreshHardware} onError={setErrorMsg} />
          ) : null}

          {bleSerial ? (
            <TouchButton variant="secondary" icon={<Bluetooth size={16} color={colors.accentInk} />} onPress={() => setBleVisible(true)}>
              {`Cài đặt Wi-Fi cho Hub (${bleSerial})`}
            </TouchButton>
          ) : null}

          {errorMsg ? (
            <SurfaceCard style={{ backgroundColor: colors.dangerSoft, borderColor: colors.danger }}>
              <AppText variant="label" color={colors.dangerInk}>{errorMsg}</AppText>
            </SurfaceCard>
          ) : null}

          {activeHouseholdId !== null && !scanned ? (
            <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.subcard, padding: 4, gap: 4 }}>
              {(["camera", "manual"] as const).map((m) => {
                const active = mobileMode === m;
                return (
                  <Pressable
                    key={m}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setMobileMode(m)}
                    style={{
                      flex: 1,
                      minHeight: 42,
                      borderRadius: LUMO_RADIUS.button,
                      backgroundColor: active ? colors.surface : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                      paddingHorizontal: 8,
                    }}
                  >
                    <AppText variant="label" numberOfLines={1} color={active ? colors.accentInk : colors.textSecondary}>
                      {m === "camera" ? "Quét QR camera" : "Nhập mã thủ công"}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {scanned ? (
            <ScannedPairConfirmCard
              scanned={scanned}
              hasHub={Boolean(hub)}
              elders={elders}
              assignedElderIds={assignedElderIds}
              slotIndex={slotIndex}
              setSlotIndex={setSlotIndex}
              wearMode={wearMode}
              setWearMode={setWearMode}
              elderId={elderId}
              setElderId={setElderId}
              busy={busy}
              onRescan={() => {
                scannedLockRef.current = false;
                setScanned(null);
                setScanError(null);
              }}
              onConfirmHub={async () => {
                await claimHubPayload(scanned.kind === "hub" ? scanned.serial_code : "", scanned.kind === "hub" ? scanned.claim_pin : "");
              }}
              onConfirmBand={async () => {
                await handlePairBand(scanned.kind === "band" ? scanned.ble_mac : "");
              }}
            />
          ) : mobileMode === "camera" || activeHouseholdId === null ? (
            <QrScannerInlineCard
              granted={Boolean(permission?.granted)}
              canAskAgain={permission?.canAskAgain !== false}
              cameraActive={cameraActive}
              torchOn={torchOn}
              scanError={scanError}
              onToggleTorch={() => setTorchOn((v) => !v)}
              onRequestPermission={() => void requestPermission()}
              onBarcodeScanned={handleQrRaw}
            />
          ) : (
            <ManualPairCard
              hasHub={Boolean(hub)}
              slotIndex={slotIndex}
              setSlotIndex={setSlotIndex}
              wearMode={wearMode}
              setWearMode={setWearMode}
              busy={busy}
              onSubmitHub={claimHubPayload}
              onSubmitBand={handlePairBand}
            />
          )}

          <QrLocationGuideCard guideTab={guideTab} setGuideTab={setGuideTab} />
        </View>
      )}
    </ScrollView>
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar title="Quét mã thiết bị" subtitle="Ghép nối nhanh LUMO Hub & LUMO Band" />
      {Platform.OS === "ios" ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
      <BleProvisionModal visible={bleVisible} defaultSerial={bleSerial || hub?.serial_code || ""} onClose={() => setBleVisible(false)} />
    </SafeAreaView>
  );
}
