import React, { useEffect, useRef, useState } from "react";
import { Linking, PermissionsAndroid, Platform, View } from "react-native";
import Constants from "expo-constants";
import { getNativeBleBridgeStatus } from "@/lib/ble-native-bridge";
import { Eye, EyeOff, ShieldCheck, Wifi } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import {
  BLE_PROV_SECURITY_SCHEME,
  BleProvisionError,
  type BleProvisionDevice,
  type BleProvisionStep,
  BleSec1ProvisionInputSchema,
  createDefaultBleProvisioningAdapter,
} from "@/lib/ble-provisioning";

interface BleProvisionModalProps {
  visible: boolean;
  defaultSerial?: string;
  onClose: () => void;
}

const STEP_LABELS: Record<BleProvisionStep, string> = {
  idle: "Sẵn sàng kết nối Bluetooth (Security 1)",
  scanning: "Đang quét LUMO Hub qua Bluetooth...",
  connecting: "Đang kết nối BLE với thiết bị...",
  sec1_handshake: "Đang bắt tay Curve25519 + PoP (claim_pin)...",
  sending_wifi: "Đang gửi cấu hình Wi-Fi 2.4 GHz sang Hub...",
  verifying: "Đang chờ Hub xác nhận kết nối Wi-Fi...",
  success: "Đã gửi Wi-Fi cho LUMO Hub qua BLE Security 1",
  error: "Chưa gửi được qua BLE Security 1",
};

export function BleProvisionModal({
  visible,
  defaultSerial = "",
  onClose,
}: BleProvisionModalProps) {
  const { colors } = useLumoTheme();
  const bridge = getNativeBleBridgeStatus(Constants);
  const attempt = useRef(0);
  const [serialCode, setSerialCode] = useState(defaultSerial);
  const [claimPin, setClaimPin] = useState("");
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [devices, setDevices] = useState<BleProvisionDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [step, setStep] = useState<BleProvisionStep>("idle");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    ++attempt.current;
    setPassword("");
    setClaimPin("");
    setSelectedDeviceId("");
    setDevices([]);
    setShowPass(false);
    if (!visible) return;
    setErrorMsg(null);
    setStatusMessage(null);
    setStep("idle");
    if (defaultSerial) setSerialCode(defaultSerial);
  }, [visible, defaultSerial]);

  const busy = step === "scanning" || step === "connecting" || step === "sec1_handshake" || step === "sending_wifi" || step === "verifying";

  const handleScan = async () => {
    setErrorMsg(null);
    setStep("scanning");
    const scan = ++attempt.current;
    try {
      if (Platform.OS === "android") {
        const permissions: Parameters<typeof PermissionsAndroid.requestMultiple>[0] = Number(Platform.Version) >= 31
          ? ["android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT"]
          : ["android.permission.ACCESS_FINE_LOCATION"];
        const granted = await PermissionsAndroid.requestMultiple(permissions);
        if (scan !== attempt.current) return;
        if (permissions.some((permission) => granted[permission] !== PermissionsAndroid.RESULTS.GRANTED)) {
          throw new BleProvisionError("BLE_SCAN_FAILED", "Vui lòng cấp quyền Bluetooth trong Cài đặt.");
        }
      }
      const found = await createDefaultBleProvisioningAdapter().scanLumoHubs(5000);
      if (scan !== attempt.current) return;
      setDevices(found);
      setSelectedDeviceId(found.length === 1 ? (found[0]?.id ?? "") : "");
      setStep("idle");
    } catch (err) {
      if (scan !== attempt.current) return;
      setStep("error");
      setErrorMsg(err instanceof BleProvisionError ? err.message : "Không quét được thiết bị Bluetooth gần bạn.");
    }
  };

  const handleProvision = async () => {
    if (!selectedDeviceId || busy) return;
    const operation = ++attempt.current;
    setErrorMsg(null);
    setStatusMessage(null);
    const parsed = BleSec1ProvisionInputSchema.safeParse({ serial_code: serialCode, claim_pin: claimPin, ssid, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin cài đặt chưa hợp lệ.");
      return;
    }

    try {
      setStep("connecting");
      const res = await createDefaultBleProvisioningAdapter().provisionWifiSec1(selectedDeviceId, parsed.data, (nextStep, msg) => {
        if (operation !== attempt.current) return;
        setStep(nextStep);
        setStatusMessage(msg);
      });
      if (operation !== attempt.current) return;
      setPassword("");
      setClaimPin("");
      setStep("success");
      setStatusMessage(`Hub đã nhận mạng ${res.connectedSsid}.`);
    } catch (err) {
      if (operation !== attempt.current) return;
      setStep("error");
      setErrorMsg(err instanceof BleProvisionError ? err.message : "Quá trình cấp Wi-Fi qua BLE chưa thành công.");
    }
  };

  return (
    <SettingsSheetModal
      visible={visible}
      title="Cài đặt Wi-Fi cho Hub"
      subtitle={`Kết nối Bluetooth gần (${BLE_PROV_SECURITY_SCHEME})`}
      onClose={() => {
        ++attempt.current;
        setPassword("");
        setClaimPin("");
        onClose();
      }}
    >
      <SurfaceCard style={{ gap: 10 }}>
        <StatusBadge
          tone={bridge.available ? "safe" : "warn"}
          label={bridge.available ? "Bluetooth sẵn sàng" : "Cần bản cài đặt hỗ trợ Bluetooth"}
        />
        <AppText variant="secondary">
          Dùng mã PIN 8 ký tự dưới đáy Hub để gửi tên và mật khẩu Wi-Fi 2.4 GHz trực tiếp qua kết nối gần.
        </AppText>
        {bridge.registered && !bridge.isExpoGo ? (
          <TouchButton variant="secondary" loading={step === "scanning"} disabled={busy} onPress={() => void handleScan()}>
            Tìm LUMO Hub ở gần
          </TouchButton>
        ) : (
          <>
            <AppText variant="secondary">Bản cài này chưa có bộ kết nối Bluetooth. Hãy vào mạng LUMO-SETUP-XXXX và mở trang cài đặt của Hub.</AppText>
            <TouchButton variant="secondary" onPress={() => void Linking.openSettings().catch(() => setErrorMsg("Hãy mở Cài đặt Wi-Fi của điện thoại."))}>Cài đặt Wi-Fi</TouchButton>
          </>
        )}
        {devices.length > 0 ? (
          <View style={{ gap: 6 }}>
            {devices.map((d) => (
              <TouchButton key={d.id} variant={selectedDeviceId === d.id ? "primary" : "secondary"} onPress={() => setSelectedDeviceId(d.id)}>
                {d.name}
              </TouchButton>
            ))}
          </View>
        ) : null}
      </SurfaceCard>

      <SurfaceCard style={{ gap: 12 }}>
        <AppTextInput
          label="Mã thiết bị Hub"
          value={serialCode}
          onChangeText={setSerialCode}
          autoCapitalize="characters"
          placeholder="Nhập mã in dưới đáy Hub"
        />
        <AppTextInput
          label="Mã PIN ghép nối (8 ký tự)"
          value={claimPin}
          onChangeText={(t) => setClaimPin(t.toUpperCase())}
          autoCapitalize="characters"
          maxLength={8}
          placeholder="Ví dụ: 7X9P2M4Q"
        />
        <AppTextInput
          label="Tên mạng Wi-Fi gia đình (2.4 GHz)"
          value={ssid}
          onChangeText={setSsid}
          placeholder="Ví dụ: NhaBaMe_24G"
        />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <AppTextInput
            flex={1}
            label="Mật khẩu Wi-Fi"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPass}
            placeholder="Nhập mật khẩu Wi-Fi"
          />
          <TouchButton
            variant="secondary"
            style={{ flexShrink: 0, height: 44 }}
            accessibilityLabel={showPass ? "Ẩn mật khẩu Wi-Fi" : "Hiện mật khẩu Wi-Fi"}
            icon={showPass ? <EyeOff size={17} color={colors.text} /> : <Eye size={17} color={colors.text} />}
            onPress={() => setShowPass((v) => !v)}
          >
            {showPass ? "Ẩn" : "Hiện"}
          </TouchButton>
        </View>
      </SurfaceCard>

      <TouchButton size="lg" fullWidth loading={busy} disabled={!selectedDeviceId || !bridge.registered} icon={<ShieldCheck size={20} color={colors.onAccent} />} onPress={() => void handleProvision()}>
        Gửi cấu hình Wi-Fi qua Bluetooth
      </TouchButton>

      <AppText variant="caption" color={colors.textSecondary}>
        Trạng thái: {statusMessage ?? STEP_LABELS[step]}
      </AppText>

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.warnSoft, borderWidth: 1, borderColor: colors.warn, padding: 12, gap: 6 }}>
          <AppText variant="label" color={colors.text}>{errorMsg}</AppText>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
            <Wifi size={16} color={colors.accentInk} style={{ marginTop: 1 }} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              Cách dự phòng: kết nối Wi-Fi phát từ LUMO Hub LUMO-SETUP-XXXX để nhập mạng gia đình.
            </AppText>
          </View>
        </View>
      ) : null}
    </SettingsSheetModal>
  );
}
