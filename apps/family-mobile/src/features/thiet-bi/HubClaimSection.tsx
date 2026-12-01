import React, { useState } from "react";
import { View } from "react-native";
import { Bluetooth, QrCode } from "lucide-react-native";
import { HubClaimRequestSchema, parseHubQrPayload } from "@lumohub/family-shared";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";

interface HubClaimSectionProps {
  householdId: number;
  initialSerial?: string;
  initialPin?: string;
  onClaimed: () => Promise<void>;
  onOpenScanner: () => void;
  onOpenBleProvision: (serialCode?: string) => void;
  onFeedback: (fb: { type: "ok" | "err"; msg: string } | null) => void;
}

export function HubClaimSection({
  householdId,
  initialSerial = "",
  initialPin = "",
  onClaimed,
  onOpenScanner,
  onOpenBleProvision,
  onFeedback,
}: HubClaimSectionProps) {
  const { colors } = useLumoTheme();
  const [qrInput, setQrInput] = useState("");
  const [serialCode, setSerialCode] = useState(initialSerial);
  const [claimPin, setClaimPin] = useState(initialPin);
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (initialSerial) setSerialCode(initialSerial);
  }, [initialSerial]);

  React.useEffect(() => {
    if (initialPin) setClaimPin(initialPin);
  }, [initialPin]);

  const handleQrPaste = (raw: string) => {
    setQrInput(raw);
    const parsed = parseHubQrPayload(raw);
    if (parsed) {
      setSerialCode(parsed.serial_code);
      setClaimPin(parsed.claim_pin);
    }
  };

  const handleSubmit = async () => {
    onFeedback(null);
    const parsed = HubClaimRequestSchema.safeParse({
      household_id: householdId,
      serial_code: serialCode,
      claim_pin: claimPin.toUpperCase(),
    });
    if (!parsed.success) {
      onFeedback({
        type: "err",
        msg: parsed.error.issues[0]?.message ?? "Vui lòng kiểm tra mã thiết bị và mã PIN 8 ký tự.",
      });
      return;
    }
    setBusy(true);
    try {
      await apiClient.claimHub(parsed.data);
      setQrInput("");
      setSerialCode("");
      setClaimPin("");
      await onClaimed();
      onFeedback({ type: "ok", msg: "Đã ghép nối LUMO Hub vào ngôi nhà." });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa ghép nối được LUMO Hub.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton
          style={{ flex: 1 }}
          icon={<QrCode size={18} color={colors.onAccent} />}
          onPress={onOpenScanner}
        >
          Quét mã QR Hub
        </TouchButton>
        <TouchButton
          variant="secondary"
          style={{ flex: 1 }}
          icon={<Bluetooth size={18} color={colors.accentInk} />}
          onPress={() => onOpenBleProvision(serialCode)}
        >
          Cấp Wi-Fi gần
        </TouchButton>
      </View>

      <AppTextInput
        label="Dán chuỗi QR (nếu có)"
        value={qrInput}
        onChangeText={handleQrPaste}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Dán chuỗi mã QR đã sao chép"
      />

      <AppTextInput
        label="Mã Serial"
        value={serialCode}
        onChangeText={setSerialCode}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="VD: LUMO-HUB-0001 (in dưới đáy Hub)"
      />

      <AppTextInput
        label="Mã PIN (8 ký tự)"
        numeric
        value={claimPin}
        onChangeText={(t) => setClaimPin(t.toUpperCase())}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={8}
        placeholder="VD: 7X9P2M4Q (in sau Hub)"
      />

      <TouchButton size="lg" fullWidth loading={busy} onPress={() => void handleSubmit()}>
        Ghép nối LUMO Hub
      </TouchButton>
    </View>
  );
}
