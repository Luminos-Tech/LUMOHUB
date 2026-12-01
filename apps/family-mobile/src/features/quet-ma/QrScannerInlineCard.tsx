import React from "react";
import { Linking, StyleSheet, View } from "react-native";
import { CameraView } from "expo-camera";
import { CameraOff, Flashlight, ShieldCheck } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface QrScannerInlineCardProps {
  granted: boolean;
  canAskAgain: boolean;
  cameraActive: boolean;
  torchOn: boolean;
  scanError: string | null;
  onToggleTorch: () => void;
  onRequestPermission: () => void;
  onBarcodeScanned: (data: string) => void;
}

export function QrScannerInlineCard({
  granted,
  canAskAgain,
  cameraActive,
  torchOn,
  scanError,
  onToggleTorch,
  onRequestPermission,
  onBarcodeScanned,
}: QrScannerInlineCardProps) {
  const { colors } = useLumoTheme();

  return (
    <SurfaceCard style={{ gap: 12 }}>
      {!granted ? (
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 14 }}>
          <CameraOff size={36} color={colors.offline} />
          <AppText variant="h2" style={{ textAlign: "center" }}>
            Cần quyền Camera để quét QR
          </AppText>
          <AppText variant="secondary" style={{ textAlign: "center" }}>
            Camera chỉ đọc mã QR tại chỗ trên điện thoại, không lưu hay truyền hình ảnh.
          </AppText>
          {canAskAgain ? (
            <TouchButton fullWidth onPress={onRequestPermission}>
              Cấp quyền Camera ngay
            </TouchButton>
          ) : (
            <TouchButton fullWidth onPress={() => void Linking.openSettings()}>
              Mở Cài đặt quyền ứng dụng
            </TouchButton>
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ height: 276, borderRadius: LUMO_RADIUS.card, overflow: "hidden", borderWidth: 2, borderColor: colors.accentBright, position: "relative" }}>
            {cameraActive ? (
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                enableTorch={torchOn}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={(res) => {
                  if (res.data) onBarcodeScanned(res.data);
                }}
              />
            ) : null}
            <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { alignItems: "center", justifyContent: "center" }]}>
              <View style={{ width: 192, height: 192 }}>
                <View style={{ position: "absolute", top: 0, left: 0, width: 28, height: 28, borderTopWidth: 3.5, borderLeftWidth: 3.5, borderTopLeftRadius: 12, borderColor: colors.accentSky }} />
                <View style={{ position: "absolute", top: 0, right: 0, width: 28, height: 28, borderTopWidth: 3.5, borderRightWidth: 3.5, borderTopRightRadius: 12, borderColor: colors.accentSky }} />
                <View style={{ position: "absolute", bottom: 0, left: 0, width: 28, height: 28, borderBottomWidth: 3.5, borderLeftWidth: 3.5, borderBottomLeftRadius: 12, borderColor: colors.accentSky }} />
                <View style={{ position: "absolute", bottom: 0, right: 0, width: 28, height: 28, borderBottomWidth: 3.5, borderRightWidth: 3.5, borderBottomRightRadius: 12, borderColor: colors.accentSky }} />
              </View>
            </View>
          </View>

          <TouchButton variant="secondary" icon={<Flashlight size={16} color={colors.accentInk} />} onPress={onToggleTorch}>
            {torchOn ? "Tắt đèn pin" : "Bật đèn pin hỗ trợ"}
          </TouchButton>

          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
            <ShieldCheck size={15} color={colors.safeInk} style={{ marginTop: 1 }} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              Camera chỉ xử lý mã QR trên máy, không lưu trữ hình ảnh.
            </AppText>
          </View>
        </View>
      )}

      {scanError ? (
        <AppText variant="caption" color={colors.dangerInk}>
          {scanError}
        </AppText>
      ) : null}
    </SurfaceCard>
  );
}