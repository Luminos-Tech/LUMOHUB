import React, { useCallback, useMemo, useState } from "react";
import { Linking, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useFocusEffect, useRouter } from "expo-router";
import { Bluetooth, CameraOff, Flashlight, QrCode } from "lucide-react-native";
import {
  BandPairRequestSchema,
  HubClaimRequestSchema,
  LUMO_RADIUS,
  parseBandQrPayload,
  parseHubQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { BleProvisionModal } from "@/components/ble/BleProvisionModal";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ManualPairFallbackCard } from "@/features/quet-ma/ManualPairFallbackCard";
import { ScannedPairConfirmCard, type ScannedQrTarget } from "@/features/quet-ma/ScannedPairConfirmCard";
import { NearFieldBandBanner } from "@/features/thiet-bi/NearFieldBandBanner";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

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

  const [torchOn, setTorchOn] = useState(false);
  const [scanned, setScanned] = useState<ScannedQrTarget | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [elderId, setElderId] = useState<number | null>(null);
  const [bleVisible, setBleVisible] = useState(false);
  const [bleSerial, setBleSerial] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => {
        setScreenFocused(false);
        setTorchOn(false);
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

  const handleQrRaw = useCallback(
    (raw: string) => {
      if (scanned) return;
      setFeedback(null);
      setScanError(null);
      const hubParsed = parseHubQrPayload(raw);
      if (hubParsed) {
        setScanned({ kind: "hub", ...hubParsed });
        return;
      }
      const bandMac = parseBandQrPayload(raw);
      if (bandMac) {
        setSlotIndex(occupiedSlots.includes(1) && !occupiedSlots.includes(2) ? 2 : 1);
        setElderId(null);
        setScanned({ kind: "band", ble_mac: bandMac });
        return;
      }
      setScanError("Mã QR chưa khớp thiết bị LUMO Hub hoặc LUMO Band.");
    },
    [occupiedSlots, scanned]
  );

  const claimHubPayload = async (serial: string, pin: string) => {
    if (!activeHouseholdId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.claimHub({ household_id: activeHouseholdId, serial_code: serial, claim_pin: pin });
      await refreshHardware();
      setBleSerial(serial);
      setScanned(null);
      setFeedback({ type: "ok", msg: `Đã ghép loa LUMO Hub (${serial}). Bạn có thể cài Wi-Fi nếu cần.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa ghép được LUMO Hub." });
    } finally {
      setBusy(false);
    }
  };

  const handlePairBand = async (rawMac: string) => {
    const hubId = overview?.hub?.id ?? null;
    if (!hubId) {
      setFeedback({ type: "err", msg: "Cần ghép loa LUMO Hub trước khi thêm vòng đeo Band." });
      return;
    }
    const cleanMac = parseBandQrPayload(rawMac) ?? rawMac.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({ slot_index: slotIndex, ble_mac: cleanMac, wear_mode: wearMode, elder_profile_id: elderId });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mã vòng đeo chưa hợp lệ." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      await refreshHardware();
      setScanned(null);
      setElderId(null);
      setFeedback({ type: "ok", msg: `Đã ghép vòng đeo LUMO Band vào vị trí ${slotIndex}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa ghép được vòng đeo." });
    } finally {
      setBusy(false);
    }
  };

  const handleManualSubmit = async (tab: "hub" | "band", rawInput: string) => {
    if (!activeHouseholdId) return;
    if (tab === "hub") {
      const qr = parseHubQrPayload(rawInput);
      const parsed = HubClaimRequestSchema.safeParse({ household_id: activeHouseholdId, serial_code: qr?.serial_code ?? "", claim_pin: qr?.claim_pin ?? "" });
      if (!parsed.success) {
        setFeedback({ type: "err", msg: "Hãy nhập đúng mã định danh dán dưới đáy loa." });
        return;
      }
      await claimHubPayload(parsed.data.serial_code, parsed.data.claim_pin);
      return;
    }
    await handlePairBand(rawInput);
  };

  const hub = overview?.hub ?? null;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}>
        <MobileTopBar title="Quét mã thiết bị" subtitle="Đưa camera vào tem QR dưới đáy loa hoặc hộp vòng đeo" />
        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={3} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<QrCode size={26} color={colors.accentInk} />}
            title="Cần có ngôi nhà trước khi ghép"
            description="Tạo ngôi nhà ở mục Bình An trước khi quét QR ghép LUMO Hub."
            ctaLabel="Về mục Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 14 }}>
            {hub ? (
              <NearFieldBandBanner hubId={hub.id} occupiedSlots={occupiedSlots} onPaired={refreshHardware} onFeedback={setFeedback} />
            ) : null}

            {feedback ? (
              <SurfaceCard style={{ backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, gap: 8 }}>
                <AppText variant="label" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{feedback.msg}</AppText>
                {feedback.type === "ok" && bleSerial ? (
                  <TouchButton variant="secondary" icon={<Bluetooth size={16} color={colors.accentInk} />} onPress={() => setBleVisible(true)}>
                    Cài đặt Wi-Fi cho loa ({bleSerial})
                  </TouchButton>
                ) : null}
              </SurfaceCard>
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
                  setScanned(null);
                  setScanError(null);
                }}
                onConfirmHub={() => claimHubPayload(scanned.kind === "hub" ? scanned.serial_code : "", scanned.kind === "hub" ? scanned.claim_pin : "")}
                onConfirmBand={() => handlePairBand(scanned.kind === "band" ? scanned.ble_mac : "")}
              />
            ) : (
              <SurfaceCard style={{ gap: 12 }}>
                {!permission?.granted ? (
                  <View style={{ alignItems: "center", gap: 12, paddingVertical: 16 }}>
                    <CameraOff size={36} color={colors.offline} />
                    <AppText variant="h2" style={{ textAlign: "center" }}>Cần quyền Camera để quét QR</AppText>
                    <AppText variant="secondary" style={{ textAlign: "center" }}>
                      Camera chỉ đọc mã QR tại chỗ trên điện thoại, không lưu hay truyền hình ảnh.
                    </AppText>
                    {permission?.canAskAgain !== false ? (
                      <TouchButton fullWidth onPress={() => void requestPermission()}>Cấp quyền Camera ngay</TouchButton>
                    ) : (
                      <TouchButton fullWidth onPress={() => void Linking.openSettings()}>Mở Cài đặt quyền ứng dụng</TouchButton>
                    )}
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    <View style={{ height: 280, borderRadius: LUMO_RADIUS.card, overflow: "hidden", borderWidth: 2, borderColor: colors.accentBright, position: "relative" }}>
                      {screenFocused ? (
                        <CameraView
                          style={{ flex: 1 }}
                          facing="back"
                          enableTorch={torchOn}
                          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                          onBarcodeScanned={(res) => {
                            if (res.data) handleQrRaw(res.data);
                          }}
                        />
                      ) : null}
                      <View pointerEvents="none" style={{ position: "absolute", top: 44, left: "50%", marginLeft: -96, width: 192, height: 192 }}>
                        <View style={{ position: "absolute", top: 0, left: 0, width: 26, height: 26, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10, borderColor: colors.accentSky }} />
                        <View style={{ position: "absolute", top: 0, right: 0, width: 26, height: 26, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10, borderColor: colors.accentSky }} />
                        <View style={{ position: "absolute", bottom: 0, left: 0, width: 26, height: 26, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10, borderColor: colors.accentSky }} />
                        <View style={{ position: "absolute", bottom: 0, right: 0, width: 26, height: 26, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10, borderColor: colors.accentSky }} />
                      </View>
                    </View>
                    <TouchButton variant="secondary" icon={<Flashlight size={16} color={colors.accentInk} />} onPress={() => setTorchOn((v) => !v)}>
                      {torchOn ? "Tắt đèn pin" : "Bật đèn pin hỗ trợ"}
                    </TouchButton>
                  </View>
                )}

                {scanError ? <AppText variant="caption" color={colors.dangerInk}>{scanError}</AppText> : null}
              </SurfaceCard>
            )}

            <ManualPairFallbackCard slotIndex={slotIndex} busy={busy} onSubmit={handleManualSubmit} />
          </View>
        )}
      </ScrollView>

      <BleProvisionModal visible={bleVisible} defaultSerial={bleSerial || hub?.serial_code || ""} onClose={() => setBleVisible(false)} />
    </SafeAreaView>
  );
}
