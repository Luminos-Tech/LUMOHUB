import React, { useEffect, useMemo, useState } from "react";
import { Modal, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bluetooth, Eye, EyeOff, ShieldCheck, Wifi, X } from "lucide-react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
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
    if (visible && defaultSerial) setSerialCode(defaultSerial);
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
      setErrorMsg(
        err instanceof BleProvisionError
          ? err.message
          : "Không quét được thiết bị Bluetooth gần bạn."
      );
    }
  };

  const handleProvision = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    const parsed = BleSec1ProvisionInputSchema.safeParse({
      serial_code: serialCode,
      claim_pin: claimPin,
      ssid,
      password,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin cài đặt chưa hợp lệ.");
      return;
    }

    try {
      setStep("connecting");
      const res = await adapter.provisionWifiSec1(
        selectedDeviceId,
        parsed.data,
        (nextStep, msg) => {
          setStep(nextStep);
          setStatusMessage(msg);
        }
      );
      setStep("success");
      setStatusMessage(`Hub đã nhận mạng ${res.connectedSsid}.`);
    } catch (err) {
      setStep("error");
      setErrorMsg(
        err instanceof BleProvisionError
          ? err.message
          : "Quá trình cấp Wi-Fi qua BLE chưa thành công."
      );
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
        <ScrollView contentContainerStyle={{ padding: 18, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <Bluetooth size={22} color={LUMO_COLORS.accent} />
              <AppText variant="h1">Cài đặt Wi-Fi BLE Security 1</AppText>
            </View>
            <TouchButton
              variant="ghost"
              accessibilityLabel="Đóng cài đặt BLE"
              icon={<X size={20} color={LUMO_COLORS.text} />}
              onPress={onClose}
            >
              Đóng
            </TouchButton>
          </View>

          <View
            style={{
              borderRadius: LUMO_RADIUS.subcard,
              backgroundColor: LUMO_COLORS.surface,
              borderWidth: 1,
              borderColor: LUMO_COLORS.border,
              padding: 14,
              gap: 8,
            }}
          >
            <StatusBadge
              tone={adapter.isNativeBleAvailable() ? "safe" : "warn"}
              label={
                adapter.isNativeBleAvailable()
                  ? "BLE Sec1 Native sẵn sàng"
                  : "Cần EAS Dev Client cho BLE"
              }
            />
            <AppText variant="secondary">
              Luồng {BLE_PROV_SECURITY_SCHEME} dùng mã PoP là claim_pin (8 ký tự dưới đáy Hub) để gửi Wi-Fi an toàn trực tiếp qua Bluetooth.
            </AppText>
            <TouchButton variant="secondary" loading={step === "scanning"} onPress={() => void handleScan()}>
              Quét LUMO Hub gần đây
            </TouchButton>
            {devices.length > 0 ? (
              <View style={{ gap: 6 }}>
                {devices.map((d) => (
                  <TouchButton
                    key={d.id}
                    variant={selectedDeviceId === d.id ? "primary" : "secondary"}
                    onPress={() => setSelectedDeviceId(d.id)}
                  >
                    {d.name} (RSSI {d.rssi} dBm)
                  </TouchButton>
                ))}
              </View>
            ) : null}
          </View>

          <View style={{ gap: 10 }}>
            <AppText variant="label">Mã máy Hub (Serial Code)</AppText>
            <TextInput
              value={serialCode}
              onChangeText={setSerialCode}
              autoCapitalize="characters"
              placeholder="VD: LH2-8F3K9A2B"
              placeholderTextColor={LUMO_COLORS.textMuted}
              style={{
                minHeight: 46,
                borderRadius: LUMO_RADIUS.subcard,
                borderWidth: 1,
                borderColor: LUMO_COLORS.border,
                backgroundColor: LUMO_COLORS.surface,
                paddingHorizontal: 14,
                fontSize: 16,
                color: LUMO_COLORS.text,
              }}
            />
            <AppText variant="label">Mã PoP (claim_pin 8 ký tự)</AppText>
            <TextInput
              value={claimPin}
              onChangeText={(t) => setClaimPin(t.toUpperCase())}
              autoCapitalize="characters"
              maxLength={8}
              placeholder="VD: 7X9P2M4Q"
              placeholderTextColor={LUMO_COLORS.textMuted}
              style={{
                minHeight: 46,
                borderRadius: LUMO_RADIUS.subcard,
                borderWidth: 1,
                borderColor: LUMO_COLORS.border,
                backgroundColor: LUMO_COLORS.surface,
                paddingHorizontal: 14,
                fontSize: 16,
                color: LUMO_COLORS.text,
              }}
            />
            <AppText variant="label">Tên mạng Wi-Fi gia đình (chỉ 2.4 GHz)</AppText>
            <TextInput
              value={ssid}
              onChangeText={setSsid}
              placeholder="VD: NhaBaMe_24G"
              placeholderTextColor={LUMO_COLORS.textMuted}
              style={{
                minHeight: 46,
                borderRadius: LUMO_RADIUS.subcard,
                borderWidth: 1,
                borderColor: LUMO_COLORS.border,
                backgroundColor: LUMO_COLORS.surface,
                paddingHorizontal: 14,
                fontSize: 16,
                color: LUMO_COLORS.text,
              }}
            />
            <AppText variant="label">Mật khẩu Wi-Fi</AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPass}
                placeholder="Nhập mật khẩu Wi-Fi"
                placeholderTextColor={LUMO_COLORS.textMuted}
                style={{
                  flex: 1,
                  minHeight: 46,
                  borderRadius: LUMO_RADIUS.subcard,
                  borderWidth: 1,
                  borderColor: LUMO_COLORS.border,
                  backgroundColor: LUMO_COLORS.surface,
                  paddingHorizontal: 14,
                  fontSize: 16,
                  color: LUMO_COLORS.text,
                }}
              />
              <TouchButton
                variant="secondary"
                accessibilityLabel={showPass ? "Ẩn mật khẩu Wi-Fi" : "Hiện mật khẩu Wi-Fi"}
                icon={showPass ? <EyeOff size={18} color={LUMO_COLORS.text} /> : <Eye size={18} color={LUMO_COLORS.text} />}
                onPress={() => setShowPass((v) => !v)}
              >
                {showPass ? "Ẩn" : "Hiện"}
              </TouchButton>
            </View>
          </View>

          <TouchButton
            size="lg"
            fullWidth
            loading={busy}
            icon={<ShieldCheck size={20} color={LUMO_COLORS.surface} />}
            onPress={() => void handleProvision()}
          >
            Gửi cấu hình Wi-Fi qua BLE Sec1
          </TouchButton>

          <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
            Trạng thái: {statusMessage ?? STEP_LABELS[step]}
          </AppText>

          {errorMsg ? (
            <View
              style={{
                borderRadius: LUMO_RADIUS.subcard,
                backgroundColor: LUMO_COLORS.warnSoft,
                borderWidth: 1,
                borderColor: LUMO_COLORS.warn,
                padding: 12,
                gap: 6,
              }}
            >
              <AppText variant="label" color={LUMO_COLORS.text}>
                {errorMsg}
              </AppText>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Wifi size={16} color={LUMO_COLORS.accent} />
                <AppText variant="caption" color={LUMO_COLORS.textSecondary} style={{ flex: 1 }}>
                  Cách dự phòng: kết nối Wi-Fi LUMO-SETUP-XXXX từ điện thoại để mở Captive Portal cấu hình mạng.
                </AppText>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
