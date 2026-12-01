import React, { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bluetooth, Eye, EyeOff, ShieldCheck, Wifi, X } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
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
  const adapter = useMemo(() => createDefaultBleProvisioningAdapter(), []);
  const [serialCode, setSerialCode] = useState(defaultSerial);
  const [claimPin, setClaimPin] = useState("");
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [devices, setDevices] = useState<BleProvisionDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("auto");
  const [step, setStep] = useState<BleProvisionStep>("idle");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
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
    try {
      const found = await adapter.scanLumoHubs(5000);
      setDevices(found);
      if (found[0]) setSelectedDeviceId(found[0].id);
      setStep("idle");
    } catch (err) {
      setStep("error");
      setErrorMsg(err instanceof BleProvisionError ? err.message : "Không quét được thiết bị Bluetooth gần bạn.");
    }
  };

  const handleProvision = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    const parsed = BleSec1ProvisionInputSchema.safeParse({ serial_code: serialCode, claim_pin: claimPin, ssid, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin cài đặt chưa hợp lệ.");
      return;
    }

    try {
      setStep("connecting");
      const res = await adapter.provisionWifiSec1(selectedDeviceId, parsed.data, (nextStep, msg) => {
        setStep(nextStep);
        setStatusMessage(msg);
      });
      setStep("success");
      setStatusMessage(`Hub đã nhận mạng ${res.connectedSsid}.`);
    } catch (err) {
      setStep("error");
      setErrorMsg(err instanceof BleProvisionError ? err.message : "Quá trình cấp Wi-Fi qua BLE chưa thành công.");
    }
  };

  const inputStyle = {
    minHeight: 46,
    borderRadius: LUMO_RADIUS.subcard,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 18,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.surface,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
            <Bluetooth size={20} color={colors.accentInk} />
            <AppText variant="h2" style={{ flex: 1 }} numberOfLines={1}>Cài đặt Wi-Fi cho Hub</AppText>
          </View>
          <TouchButton variant="ghost" accessibilityLabel="Đóng cài đặt BLE" icon={<X size={20} color={colors.text} />} onPress={onClose}>
            Đóng
          </TouchButton>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}>

          <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 8 }}>
            <StatusBadge tone={adapter.isNativeBleAvailable() ? "safe" : "warn"} label={adapter.isNativeBleAvailable() ? "Bluetooth sẵn sàng" : "Cần bản cài đặt hỗ trợ Bluetooth"} />
            <AppText variant="secondary">
              Dùng mã PIN 8 ký tự dưới đáy Hub ({BLE_PROV_SECURITY_SCHEME}) để gửi tên và mật khẩu Wi-Fi trực tiếp qua kết nối gần.
            </AppText>
            <TouchButton variant="secondary" loading={step === "scanning"} onPress={() => void handleScan()}>
              Tìm LUMO Hub ở gần
            </TouchButton>
            {devices.length > 0 ? (
              <View style={{ gap: 6 }}>
                {devices.map((d) => (
                  <TouchButton key={d.id} variant={selectedDeviceId === d.id ? "primary" : "secondary"} onPress={() => setSelectedDeviceId(d.id)}>
                    {d.name}
                  </TouchButton>
                ))}
              </View>
            ) : null}
          </View>

          <View style={{ gap: 10 }}>
            <AppText variant="label">Mã thiết bị Hub</AppText>
            <TextInput value={serialCode} onChangeText={setSerialCode} autoCapitalize="characters" placeholder="Nhập mã in dưới đáy Hub" placeholderTextColor={colors.textMuted} style={inputStyle} />
            <AppText variant="label">Mã PIN ghép nối (8 ký tự)</AppText>
            <TextInput value={claimPin} onChangeText={(t) => setClaimPin(t.toUpperCase())} autoCapitalize="characters" maxLength={8} placeholder="VD: 7X9P2M4Q" placeholderTextColor={colors.textMuted} style={inputStyle} />
            <AppText variant="label">Tên mạng Wi-Fi gia đình (2.4 GHz)</AppText>
            <TextInput value={ssid} onChangeText={setSsid} placeholder="VD: NhaBaMe_24G" placeholderTextColor={colors.textMuted} style={inputStyle} />
            <AppText variant="label">Mật khẩu Wi-Fi</AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TextInput value={password} onChangeText={setPassword} secureTextEntry={!showPass} placeholder="Nhập mật khẩu Wi-Fi" placeholderTextColor={colors.textMuted} style={{ ...inputStyle, flex: 1 }} />
              <TouchButton
                variant="secondary"
                accessibilityLabel={showPass ? "Ẩn mật khẩu Wi-Fi" : "Hiện mật khẩu Wi-Fi"}
                icon={showPass ? <EyeOff size={18} color={colors.text} /> : <Eye size={18} color={colors.text} />}
                onPress={() => setShowPass((v) => !v)}
              >
                {showPass ? "Ẩn" : "Hiện"}
              </TouchButton>
            </View>
          </View>

          <TouchButton size="lg" fullWidth loading={busy} icon={<ShieldCheck size={20} color={colors.onAccent} />} onPress={() => void handleProvision()}>
            Gửi cấu hình Wi-Fi qua Bluetooth
          </TouchButton>

          <AppText variant="caption" color={colors.textSecondary}>
            Trạng thái: {statusMessage ?? STEP_LABELS[step]}
          </AppText>

          {errorMsg ? (
            <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.warnSoft, borderWidth: 1, borderColor: colors.warn, padding: 12, gap: 6 }}>
              <AppText variant="label" color={colors.text}>{errorMsg}</AppText>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Wifi size={16} color={colors.accentInk} />
                <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                  Cách dự phòng: kết nối Wi-Fi phát từ LUMO Hub LUMO-SETUP-XXXX để nhập mạng gia đình.
                </AppText>
              </View>
            </View>
          ) : null}
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
