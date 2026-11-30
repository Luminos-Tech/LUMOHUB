import React, { useEffect, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { Bluetooth, ChevronDown, Mic, MicOff, Minus, Plus, Volume2 } from "lucide-react-native";
import { type HubOverview, HubSettingsPatchSchema, isHubHeartbeatStale, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { HubClaimSection } from "@/features/thiet-bi/HubClaimSection";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";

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
  helper,
  valueText,
  onMinus,
  onPlus,
}: {
  label: string;
  helper?: string;
  valueText: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  const { colors } = useLumoTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="label">{label}</AppText>
        {helper ? <AppText variant="caption">{helper}</AppText> : null}
        <AppText variant="num" color={colors.accentInk}>{valueText}</AppText>
      </View>
      <View style={{ flexDirection: "row", gap: 6 }}>
        <TouchButton variant="secondary" accessibilityLabel={`Giảm ${label}`} icon={<Minus size={16} color={colors.text} />} onPress={onMinus}>{null}</TouchButton>
        <TouchButton variant="secondary" accessibilityLabel={`Tăng ${label}`} icon={<Plus size={16} color={colors.text} />} onPress={onPlus}>{null}</TouchButton>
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
  const { colors } = useLumoTheme();
  const [volume, setVolume] = useState(hub?.speaker_volume ?? 80);
  const [brightness, setBrightness] = useState(hub?.led_brightness ?? 70);
  const [graceSec, setGraceSec] = useState(hub?.grace_period_sec ?? 20);
  const [showTech, setShowTech] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const hubId = hub?.id;
  const hubVol = hub?.speaker_volume;
  const hubLed = hub?.led_brightness;
  const hubGrace = hub?.grace_period_sec;

  useEffect(() => {
    if (hubId == null) return;
    if (typeof hubVol === "number") setVolume(hubVol);
    if (typeof hubLed === "number") setBrightness(hubLed);
    if (typeof hubGrace === "number") setGraceSec(hubGrace);
  }, [hubId, hubVol, hubLed, hubGrace]);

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
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa lưu được cài đặt Hub." });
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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh kiểm tra âm thanh và đèn Halo xuống Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Hub hiện ngoại tuyến, chưa thể kiểm tra." });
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
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Hub." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Image
          source={hub ? require("../../../assets/images/hub-front-hero.webp") : require("../../../assets/images/setup-qr-pairing.webp")}
          accessibilityLabel={hub ? "LUMO Hub không màn hình" : "Mặt đáy LUMO Hub có mã QR ghép nối"}
          style={{ width: 82, height: 82, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border }}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <AppText variant="h2">LUMO Hub</AppText>
            <StatusBadge tone={hub ? (hubOnline ? "safe" : "offline") : "offline"} label={hub ? (hubOnline ? "Đang trực tuyến" : "Ngoại tuyến") : "Chưa ghép nối"} />
          </View>
          {hub ? (
            <AppText variant="caption">
              {wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)} · Cập nhật {formatTimeHHMM(hub.last_heartbeat_at, timezone)}
            </AppText>
          ) : (
            <AppText variant="secondary">Quét mã QR hoặc nhập mã in ở mặt đáy thiết bị.</AppText>
          )}
        </View>
      </View>

      {hub ? (
        <View style={{ gap: 12 }}>
          <SurfaceCard elevated style={{ gap: 6 }}>
            <AppText variant="caption">Nguồn & Pin dự phòng</AppText>
            <AppText variant="label">
              {hub.is_charging_ac ? `Đang cắm điện · Pin dự phòng ${hub.battery_pct ?? "--"}%` : `Đang chạy pin dự phòng (${hub.battery_pct ?? "--"}%)`}
            </AppText>
          </SurfaceCard>

          <SurfaceCard elevated style={{ gap: 6 }}>
            <AppText variant="caption">Nút gạt mic mặt sau</AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {hub.mic_muted_hw ? <MicOff size={16} color={colors.offline} /> : <Mic size={16} color={colors.safeInk} />}
              <AppText variant="label">{hub.mic_muted_hw ? "Đang gạt tắt" : "Đang bật thu âm"}</AppText>
            </View>
          </SurfaceCard>

          <StepperRow label="Âm lượng Hub" valueText={`${volume}%`} onMinus={() => setVolume((v) => Math.max(0, v - 10))} onPlus={() => setVolume((v) => Math.min(100, v + 10))} />
          <StepperRow label="Độ sáng dải đèn Halo" valueText={`${brightness}%`} onMinus={() => setBrightness((v) => Math.max(0, v - 10))} onPlus={() => setBrightness((v) => Math.min(100, v + 10))} />
          <StepperRow
            label="Thời gian chờ bấm hủy khi rơi Band"
            helper="Để ba mẹ bấm hủy nếu lỡ làm rơi Band."
            valueText={`${graceSec} giây`}
            onMinus={() => setGraceSec((v) => Math.max(10, v - 5))}
            onPlus={() => setGraceSec((v) => Math.min(30, v + 5))}
          />

          <TouchButton fullWidth loading={busy} onPress={() => void handleSaveSettings()}>Lưu cài đặt âm thanh và đèn Halo</TouchButton>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <TouchButton variant="secondary" style={{ flex: 1 }} disabled={busy || !hubOnline} icon={<Volume2 size={16} color={colors.accentInk} />} onPress={() => void handleSelfTest()}>
              Thử âm thanh & Đèn
            </TouchButton>
            <TouchButton variant="secondary" style={{ flex: 1 }} icon={<Bluetooth size={16} color={colors.accentInk} />} onPress={() => onOpenBleProvision(hub.serial_code)}>
              Đổi Wi-Fi BLE
            </TouchButton>
          </View>

          <SurfaceCard elevated style={{ gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowTech((v) => !v)}
              style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32 }}
            >
              <AppText variant="label" color={colors.textSecondary}>Thông số kỹ thuật & Quản lý nâng cao</AppText>
              <ChevronDown size={16} color={colors.textMuted} style={{ transform: [{ rotate: showTech ? "180deg" : "0deg" }] }} />
            </Pressable>

            {showTech ? (
              <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                <AppText variant="caption">Mã thiết bị: {hub.serial_code}</AppText>
                <AppText variant="caption">Phần mềm: {hub.firmware_version || "Chưa rõ"}</AppText>
                <AppText variant="caption">Tín hiệu: {typeof hub.rssi_dbm === "number" ? `${hub.rssi_dbm} dBm` : "--"}</AppText>
                {!confirmUnclaim ? (
                  <TouchButton variant="ghost" disabled={busy} onPress={() => setConfirmUnclaim(true)}>
                    <AppText variant="label" color={colors.dangerInk}>Gỡ liên kết Hub khỏi nhà</AppText>
                  </TouchButton>
                ) : (
                  <View style={{ borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.dangerSoft, padding: 12, gap: 8 }}>
                    <AppText variant="label" color={colors.dangerInk}>Chắc chắn gỡ Hub khỏi nhà?</AppText>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TouchButton variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => setConfirmUnclaim(false)}>Hủy</TouchButton>
                      <TouchButton variant="danger" style={{ flex: 1 }} loading={busy} onPress={() => void handleUnclaim()}>Gỡ Hub</TouchButton>
                    </View>
                  </View>
                )}
              </View>
            ) : null}
          </SurfaceCard>
        </View>
      ) : (
        <HubClaimSection householdId={householdId} initialSerial={scannedSerial} initialPin={scannedPin} onClaimed={onChanged} onOpenScanner={onOpenHubScanner} onOpenBleProvision={onOpenBleProvision} onFeedback={setFeedback} />
      )}

      {feedback ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{feedback.msg}</AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
