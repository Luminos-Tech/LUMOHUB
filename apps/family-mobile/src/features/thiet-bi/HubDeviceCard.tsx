import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { Battery, Bluetooth, Mic, MicOff, Minus, Plus, Sun, Timer, Volume2, Zap } from "lucide-react-native";
import { type HubOverview, HubSettingsPatchSchema, isHubHeartbeatStale, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { HubClaimSection } from "@/features/thiet-bi/HubClaimSection";
import { HubTechAccordion } from "@/features/thiet-bi/HubTechAccordion";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";

interface HubDeviceCardProps {
  householdId: number;
  timezone: string;
  hub: HubOverview | null;
  scannedSerial?: string;
  scannedPin?: string;
  embedded?: boolean;
  onChanged: () => Promise<void>;
  onOpenHubScanner: () => void;
  onOpenBleProvision: (serialCode?: string) => void;
}

function StepperRow({
  icon,
  label,
  helper,
  valueText,
  divided = false,
  disableMinus,
  disablePlus,
  onMinus,
  onPlus,
}: {
  icon: React.ReactNode;
  label: string;
  helper?: string;
  valueText: string;
  divided?: boolean;
  disableMinus?: boolean;
  disablePlus?: boolean;
  onMinus: () => void;
  onPlus: () => void;
}) {
  const { colors } = useLumoTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        paddingVertical: 10,
        borderTopWidth: divided ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
            {icon}
            <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</AppText>
          </View>
          <View style={{ backgroundColor: colors.surface, borderRadius: LUMO_RADIUS.pill, paddingHorizontal: 9, paddingVertical: 2 }}>
            <AppText variant="caption" color={colors.accentInk}>{valueText}</AppText>
          </View>
        </View>
        {helper ? <AppText variant="caption" color={colors.textMuted}>{helper}</AppText> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 6, flexShrink: 0 }}>
        <TouchButton
          variant="secondary"
          size="sm"
          disabled={disableMinus}
          accessibilityLabel={`Giảm ${label}`}
          icon={<Minus size={15} color={colors.text} />}
          onPress={onMinus}
        >
          {null}
        </TouchButton>
        <TouchButton
          variant="secondary"
          size="sm"
          disabled={disablePlus}
          accessibilityLabel={`Tăng ${label}`}
          icon={<Plus size={15} color={colors.text} />}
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
  embedded = false,
  onChanged,
  onOpenHubScanner,
  onOpenBleProvision,
}: HubDeviceCardProps) {
  const { colors } = useLumoTheme();
  const [volume, setVolume] = useState(hub?.speaker_volume ?? 80);
  const [brightness, setBrightness] = useState(hub?.led_brightness ?? 70);
  const [graceSec, setGraceSec] = useState(hub?.grace_period_sec ?? 20);
  const [busy, setBusy] = useState(false);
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
    const parsed = HubSettingsPatchSchema.safeParse({
      speaker_volume: volume,
      led_brightness: brightness,
      grace_period_sec: graceSec,
    });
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
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã gỡ liên kết LUMO Hub khỏi ngôi nhà." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Hub." });
    } finally {
      setBusy(false);
    }
  };

  const content = (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Image
          source={hub ? require("../../../assets/images/hub-front-hero.webp") : require("../../../assets/images/setup-qr-pairing.webp")}
          accessibilityLabel={hub ? "LUMO Hub không màn hình" : "Mặt đáy LUMO Hub có mã QR ghép nối"}
          style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.surfaceElevated }}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <AppText variant="h2">LUMO Hub</AppText>
            <StatusBadge
              tone={hub ? (hubOnline ? "safe" : "offline") : "offline"}
              label={hub ? (hubOnline ? "Trực tuyến" : "Ngoại tuyến") : "Chưa ghép nối"}
            />
          </View>
          {hub ? (
            <AppText variant="caption" numberOfLines={1}>
              {wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)} · Cập nhật {formatTimeHHMM(hub.last_heartbeat_at, timezone)}
            </AppText>
          ) : (
            <AppText variant="secondary">Quét mã QR hoặc nhập mã in ở mặt đáy thiết bị.</AppText>
          )}
        </View>
      </View>

      {hub ? (
        <View style={{ gap: 10 }}>
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, flexDirection: "row" }}>
            <View style={{ flex: 1, paddingRight: 10, gap: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                {hub.is_charging_ac ? <Zap size={14} color={colors.powerInk} /> : <Battery size={14} color={colors.warnInk} />}
                <AppText variant="caption">Nguồn & Pin</AppText>
              </View>
              <AppText variant="label" numberOfLines={1}>
                {hub.is_charging_ac ? `Cắm điện · ${hub.battery_pct ?? "--"}%` : `Pin · ${hub.battery_pct ?? "--"}%`}
              </AppText>
            </View>
            <View style={{ flex: 1, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: colors.border, gap: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                {hub.mic_muted_hw ? <MicOff size={14} color={colors.offline} /> : <Mic size={14} color={colors.safeInk} />}
                <AppText variant="caption">Công tắc mic</AppText>
              </View>
              <AppText variant="label" numberOfLines={1}>{hub.mic_muted_hw ? "Đang tắt" : "Đang bật"}</AppText>
            </View>
          </View>

          <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
            <StepperRow
              icon={<Volume2 size={16} color={colors.accentInk} />}
              label="Âm lượng Hub"
              valueText={`${volume}%`}
              disableMinus={volume <= 0}
              disablePlus={volume >= 100}
              onMinus={() => setVolume((v) => Math.max(0, v - 10))}
              onPlus={() => setVolume((v) => Math.min(100, v + 10))}
            />
            <StepperRow
              divided
              icon={<Sun size={16} color={colors.accentInk} />}
              label="Độ sáng đèn Halo"
              valueText={`${brightness}%`}
              disableMinus={brightness <= 0}
              disablePlus={brightness >= 100}
              onMinus={() => setBrightness((v) => Math.max(0, v - 10))}
              onPlus={() => setBrightness((v) => Math.min(100, v + 10))}
            />
            <StepperRow
              divided
              icon={<Timer size={16} color={colors.accentInk} />}
              label="Chờ hủy rơi Band"
              helper="Thời gian ba mẹ bấm hủy nếu lỡ rơi Band."
              valueText={`${graceSec} giây`}
              disableMinus={graceSec <= 10}
              disablePlus={graceSec >= 30}
              onMinus={() => setGraceSec((v) => Math.max(10, v - 5))}
              onPlus={() => setGraceSec((v) => Math.min(30, v + 5))}
            />
          </View>

          <TouchButton fullWidth loading={busy} onPress={() => void handleSaveSettings()}>
            Lưu cài đặt Hub
          </TouchButton>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton variant="secondary" style={{ flex: 1 }} disabled={busy || !hubOnline} icon={<Volume2 size={16} color={colors.accentInk} />} onPress={() => void handleSelfTest()}>
              Thử Hub
            </TouchButton>
            <TouchButton variant="secondary" style={{ flex: 1 }} icon={<Bluetooth size={16} color={colors.accentInk} />} onPress={() => onOpenBleProvision(hub.serial_code)}>
              Đổi Wi-Fi BLE
            </TouchButton>
          </View>

          <HubTechAccordion hub={hub} busy={busy} onUnclaim={handleUnclaim} />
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
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
            {feedback.msg}
          </AppText>
        </View>
      ) : null}
    </View>
  );

  return embedded ? content : <SurfaceCard>{content}</SurfaceCard>;
}