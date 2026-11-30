import React, { useEffect, useState } from "react";
import { Linking, Modal, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { CameraOff, QrCode, X } from "lucide-react-native";
import {
  LUMO_COLORS,
  LUMO_RADIUS,
  parseBandQrPayload,
  parseHubQrPayload,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";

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
  const [permission, requestPermission] = useCameraPermissions();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scannedLock, setScannedLock] = useState(false);

  useEffect(() => {
    if (visible) {
      setErrorMsg(null);
      setScannedLock(false);
    }
  }, [visible]);

  const handleBarcode = (raw: string) => {
    if (scannedLock) return;
    if (mode === "hub") {
      const parsed = parseHubQrPayload(raw);
      if (!parsed) {
        setErrorMsg("Mã QR chưa đúng định dạng LUMO2:SERIAL:PIN ở đáy Hub.");
        return;
      }
      setScannedLock(true);
      onScannedHub?.(parsed);
      onClose();
      return;
    }

    const mac = parseBandQrPayload(raw);
    if (!mac) {
      setErrorMsg("Mã QR chưa đúng định dạng LUMOBAND:MAC ở hộp vòng đeo.");
      return;
    }
    setScannedLock(true);
    onScannedBand?.(mac);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: LUMO_COLORS.bg, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <QrCode size={22} color={LUMO_COLORS.accent} />
            <AppText variant="h1">
              {mode === "hub" ? "Quét QR LUMO Hub v2" : "Quét QR LUMO Band v2"}
            </AppText>
          </View>
          <TouchButton
            variant="ghost"
            accessibilityLabel="Đóng máy quét QR"
            icon={<X size={22} color={LUMO_COLORS.text} />}
            onPress={onClose}
          >
            Đóng
          </TouchButton>
        </View>

        <AppText variant="secondary">
          {mode === "hub"
            ? "Đưa camera lại tem QR LUMO2 dưới mặt đáy LUMO Hub v2."
            : "Đưa camera lại tem QR LUMOBAND trên hộp hoặc mặt lưng vòng đeo."}
        </AppText>

        {!permission?.granted ? (
          <View
            style={{
              flex: 1,
              borderRadius: LUMO_RADIUS.card,
              backgroundColor: LUMO_COLORS.surface,
              borderWidth: 1,
              borderColor: LUMO_COLORS.border,
              padding: 24,
              alignItems: "center",
              justifyContent: "center",
              gap: 14,
            }}
          >
            <CameraOff size={40} color={LUMO_COLORS.offline} />
            <AppText variant="h2" style={{ textAlign: "center" }}>
              Cần quyền Camera để quét mã QR
            </AppText>
            <AppText variant="secondary" style={{ textAlign: "center" }}>
              Nếu bạn muốn nhập mã bằng tay, hãy đóng màn hình này và gõ chuỗi QR ở bên dưới.
            </AppText>
            {permission?.canAskAgain !== false ? (
              <TouchButton size="lg" fullWidth onPress={() => void requestPermission()}>
                Cấp quyền Camera ngay
              </TouchButton>
            ) : (
              <TouchButton size="lg" fullWidth onPress={() => void Linking.openSettings()}>
                Mở Cài đặt quyền ứng dụng
              </TouchButton>
            )}
            <TouchButton variant="secondary" fullWidth onPress={onClose}>
              Nhập mã bằng tay
            </TouchButton>
          </View>
        ) : (
          <View
            style={{
              flex: 1,
              borderRadius: LUMO_RADIUS.card,
              overflow: "hidden",
              borderWidth: 2,
              borderColor: LUMO_COLORS.accent,
            }}
          >
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={(res) => {
                if (res.data) handleBarcode(res.data);
              }}
            />
          </View>
        )}

        {errorMsg ? (
          <View
            style={{
              borderRadius: LUMO_RADIUS.subcard,
              backgroundColor: LUMO_COLORS.dangerSoft,
              padding: 12,
            }}
          >
            <AppText variant="label" color={LUMO_COLORS.danger}>
              {errorMsg}
            </AppText>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
