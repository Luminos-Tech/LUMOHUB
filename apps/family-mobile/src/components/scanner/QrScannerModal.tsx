import React, { useEffect, useRef, useState } from "react";
import { Linking, Modal, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { CameraOff, QrCode, X } from "lucide-react-native";
import { LUMO_RADIUS, parseBandQrPayload, parseHubQrPayload } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

export type QrScanMode = "hub" | "band";

interface QrScannerModalProps {
  visible: boolean;
  mode: QrScanMode;
  onClose: () => void;
  onScannedHub?: (data: { serial_code: string; claim_pin: string }) => void;
  onScannedBand?: (bleMac: string) => void;
}

export function QrScannerModal({
  visible,
  mode,
  onClose,
  onScannedHub,
  onScannedBand,
}: QrScannerModalProps) {
  const { colors } = useLumoTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scannedLockRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setErrorMsg(null);
      scannedLockRef.current = false;
    }
  }, [visible]);

  const handleBarcode = (raw: string) => {
    if (scannedLockRef.current) return;
    if (mode === "hub") {
      const parsed = parseHubQrPayload(raw);
      if (!parsed) {
        setErrorMsg("Mã QR chưa khớp với tem dưới mặt đáy LUMO Hub.");
        return;
      }
      scannedLockRef.current = true;
      onScannedHub?.(parsed);
      onClose();
      return;
    }

    const mac = parseBandQrPayload(raw);
    if (!mac) {
      setErrorMsg("Mã QR chưa khớp với tem trên hộp LUMO Band.");
      return;
    }
    scannedLockRef.current = true;
    onScannedBand?.(mac);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <QrCode size={22} color={colors.accentInk} />
            <AppText variant="h1">{mode === "hub" ? "Quét QR LUMO Hub" : "Quét QR Band"}</AppText>
          </View>
          <TouchButton variant="ghost" accessibilityLabel="Đóng máy quét QR" icon={<X size={22} color={colors.text} />} onPress={onClose}>
            Đóng
          </TouchButton>
        </View>

        <AppText variant="secondary">
          {mode === "hub"
            ? "Đưa camera lại gần tem QR dưới mặt đáy LUMO Hub."
            : "Đưa camera lại gần tem QR trên hộp hoặc mặt lưng Band."}
        </AppText>

        {!permission?.granted ? (
          <View style={{ flex: 1, borderRadius: LUMO_RADIUS.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 24, alignItems: "center", justifyContent: "center", gap: 14 }}>
            <CameraOff size={40} color={colors.offline} />
            <AppText variant="h2" style={{ textAlign: "center" }}>Cần quyền Camera để quét mã QR</AppText>
            <AppText variant="secondary" style={{ textAlign: "center" }}>
              Nếu bạn muốn nhập mã bằng tay, hãy đóng màn hình này và nhập bên dưới.
            </AppText>
            {permission?.canAskAgain !== false ? (
              <TouchButton size="lg" fullWidth onPress={() => void requestPermission()}>Cấp quyền Camera ngay</TouchButton>
            ) : (
              <TouchButton size="lg" fullWidth onPress={() => void Linking.openSettings()}>Mở Cài đặt quyền ứng dụng</TouchButton>
            )}
            <TouchButton variant="secondary" fullWidth onPress={onClose}>Nhập mã bằng tay</TouchButton>
          </View>
        ) : (
          <View style={{ flex: 1, borderRadius: LUMO_RADIUS.card, overflow: "hidden", borderWidth: 2, borderColor: colors.accentBright }}>
            {visible ? (
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={(res) => {
                  if (res.data) handleBarcode(res.data);
                }}
              />
            ) : null}
          </View>
        )}

        {errorMsg ? (
          <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
            <AppText variant="label" color={colors.dangerInk}>{errorMsg}</AppText>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
