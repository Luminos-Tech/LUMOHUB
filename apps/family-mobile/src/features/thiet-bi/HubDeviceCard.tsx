import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { Bluetooth, Mic, MicOff, Minus, Plus, Volume2 } from "lucide-react-native";
import {
  type HubOverview,
  HubSettingsPatchSchema,
  isHubHeartbeatStale,
  LUMO_COLORS,
  LUMO_RADIUS,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { HubClaimSection } from "@/features/thiet-bi/HubClaimSection";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatTimeHHMM } from "@/lib/format";

interface HubDeviceCardProps {
  householdId: number;
  timezone: string;
  hub: HubOverview | null;
  scannedSerial?: string;
  scannedPin?: string;
  onChanged: () => Promise<void>;
  onOpenHubScanner: () => void;
  onOpenBleProvision: (serialCode?: string) => void;
}

function StepperRow({
  label,
  valueText,
  onMinus,
  onPlus,
}: {
  label: string;
  valueText: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <View style={{ flex: 1 }}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="num" color={LUMO_COLORS.accent}>
          {valueText}
        </AppText>
      </View>
      <View style={{ flexDirection: "row", gap: 6 }}>
        <TouchButton
          variant="secondary"
          accessibilityLabel={`Giảm ${label}`}
          icon={<Minus size={16} color={LUMO_COLORS.text} />}
          onPress={onMinus}
        >
          {null}
        </TouchButton>
        <TouchButton
          variant="secondary"
          accessibilityLabel={`Tăng ${label}`}
          icon={<Plus size={16} color={LUMO_COLORS.text} />}
          onPress={onPlus}
        >
          {null}
        </TouchButton>
      </View>
    </View>
  );
}

export function HubDeviceCard({
  householdId,
  timezone,
  hub,
  scannedSerial,
  scannedPin,
  onChanged,
  onOpenHubScanner,
  onOpenBleProvision,
}: HubDeviceCardProps) {
  const [volume, setVolume] = useState(hub?.speaker_volume ?? 80);
  const [brightness, setBrightness] = useState(hub?.led_brightness ?? 70);
  const [graceSec, setGraceSec] = useState(hub?.grace_period_sec ?? 20);
  const [busy, setBusy] = useState(false);
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!hub) return;
    if (typeof hub.speaker_volume === "number") setVolume(hub.speaker_volume);
    if (typeof hub.led_brightness === "number") setBrightness(hub.led_brightness);
    if (typeof hub.grace_period_sec === "number") setGraceSec(hub.grace_period_sec);
  }, [hub]);

  const hubOnline = hub ? hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at) : false;

  const handleSaveSettings = async () => {
    if (!hub) return;
    const parsed = HubSettingsPatchSchema.safeParse({ speaker_volume: volume, led_brightness: brightness, grace_period_sec: graceSec });
    if (!parsed.success) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.patchHubSettings(hub.id, parsed.data);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã đồng bộ âm lượng và đèn Halo xuống LUMO Hub." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa lưu được cài đặt Hub.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSelfTest = async () => {
    if (!hub) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.selfTestHub(hub.id);
      setFeedback({ type: "ok", msg: "Đã gửi lệnh kiểm tra loa và đèn Halo xuống Hub." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Hub hiện ngoại tuyến, chưa thể kiểm tra.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUnclaim = async () => {
    if (!hub) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.unclaimHub(hub.id);
      setConfirmUnclaim(false);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã gỡ liên kết LUMO Hub khỏi ngôi nhà." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Hub.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Image
          source={
            hub
              ? require("../../../assets/images/hub-front-hero.webp")
              : require("../../../assets/images/setup-qr-pairing.webp")
          }
          accessibilityLabel={
            hub ? "Thiết bị LUMO Hub v2 Warm Chalk không màn hình" : "Mặt đáy LUMO Hub v2 có mã QR ghép nối"
          }
          style={{
            width: 82,
            height: 82,
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: LUMO_COLORS.surfaceElevated,
            borderWidth: 1,
            borderColor: LUMO_COLORS.border,
          }}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <AppText variant="h2">LUMO Hub v2</AppText>
            <StatusBadge
              tone={hub ? (hubOnline ? "safe" : "offline") : "offline"}
              label={hub ? (hubOnline ? "Đang trực tuyến" : "Ngoại tuyến") : "Chưa ghép nối"}
            />
          </View>
          {hub ? (
            <AppText variant="caption">
              Mã {hub.serial_code} · {hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"} · Nhịp cuối{" "}
              {formatTimeHHMM(hub.last_heartbeat_at, timezone)}
            </AppText>
          ) : (
            <AppText variant="secondary">
              Quét mã QR hoặc nhập serial + PIN 8 ký tự ở mặt đáy thiết bị.
            </AppText>
          )}
        </View>
      </View>

      {hub ? (
        <View style={{ gap: 12 }}>
          <SurfaceCard elevated style={{ gap: 6 }}>
            <AppText variant="caption">Nguồn & Pin dự phòng 1S2P</AppText>
            <AppText variant="label">
              {hub.is_charging_ac
                ? `Cắm điện AC · Pin dự phòng ${hub.battery_pct ?? "--"}%`
                : `Đang chạy pin dự phòng 1S2P (${hub.battery_pct ?? "--"}%)`}
            </AppText>
          </SurfaceCard>

          <SurfaceCard elevated style={{ gap: 6 }}>
            <AppText variant="caption">Công tắc gạt Mic mặt sau (GPIO38)</AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {hub.mic_muted_hw ? (
                <MicOff size={16} color={LUMO_COLORS.offline} />
              ) : (
                <Mic size={16} color={LUMO_COLORS.safe} />
              )}
              <AppText variant="label">
                {hub.mic_muted_hw ? "Đang gạt tắt bằng công tắc cơ" : "Đang bật thu âm"}
              </AppText>
            </View>
          </SurfaceCard>

          <StepperRow
            label="Âm lượng loa Hub"
            valueText={`${volume}%`}
            onMinus={() => setVolume((v) => Math.max(0, v - 10))}
            onPlus={() => setVolume((v) => Math.min(100, v + 10))}
          />
          <StepperRow
            label="Độ sáng đèn Halo"
            valueText={`${brightness}%`}
            onMinus={() => setBrightness((v) => Math.max(0, v - 10))}
            onPlus={() => setBrightness((v) => Math.min(100, v + 10))}
          />
          <StepperRow
            label="Thời gian chờ bấm hủy (Grace Period)"
            valueText={`${graceSec} giây`}
            onMinus={() => setGraceSec((v) => Math.max(10, v - 5))}
            onPlus={() => setGraceSec((v) => Math.min(30, v + 5))}
          />

          <TouchButton fullWidth loading={busy} onPress={() => void handleSaveSettings()}>
            Lưu cài đặt loa và đèn Halo
          </TouchButton>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <TouchButton
              variant="secondary"
              style={{ flex: 1 }}
              disabled={busy || !hubOnline}
              icon={<Volume2 size={16} color={LUMO_COLORS.accent} />}
              onPress={() => void handleSelfTest()}
            >
              Thử Loa & Đèn
            </TouchButton>
            <TouchButton
              variant="secondary"
              style={{ flex: 1 }}
              icon={<Bluetooth size={16} color={LUMO_COLORS.accent} />}
              onPress={() => onOpenBleProvision(hub.serial_code)}
            >
              Đổi Wi-Fi BLE
            </TouchButton>
          </View>

          {!confirmUnclaim ? (
            <TouchButton variant="ghost" disabled={busy} onPress={() => setConfirmUnclaim(true)}>
              <AppText variant="label" color={LUMO_COLORS.danger}>Gỡ liên kết Hub khỏi nhà</AppText>
            </TouchButton>
          ) : (
            <View style={{ borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: LUMO_COLORS.danger, backgroundColor: LUMO_COLORS.dangerSoft, padding: 12, gap: 8 }}>
              <AppText variant="label" color={LUMO_COLORS.danger}>Chắc chắn gỡ Hub khỏi nhà? Chỉ chủ hộ thực hiện được.</AppText>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchButton variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => setConfirmUnclaim(false)}>Hủy</TouchButton>
                <TouchButton variant="danger" style={{ flex: 1 }} loading={busy} onPress={() => void handleUnclaim()}>Gỡ Hub</TouchButton>
              </View>
            </View>
          )}
        </View>
      ) : (
        <HubClaimSection
          householdId={householdId}
          initialSerial={scannedSerial}
          initialPin={scannedPin}
          onClaimed={onChanged}
          onOpenScanner={onOpenHubScanner}
          onOpenBleProvision={onOpenBleProvision}
          onFeedback={setFeedback}
        />
      )}

      {feedback ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? LUMO_COLORS.safeSoft : LUMO_COLORS.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={feedback.type === "ok" ? LUMO_COLORS.safe : LUMO_COLORS.danger}>{feedback.msg}</AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
