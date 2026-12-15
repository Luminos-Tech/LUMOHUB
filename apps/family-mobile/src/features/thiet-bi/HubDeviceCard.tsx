import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Battery, Bluetooth, Check, Mic, MicOff, Sun, Timer, Volume2, Wifi, WifiOff, Zap } from "lucide-react-native";
import { type HubOverview, HubSettingsPatchSchema, isHubHeartbeatStale, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { DeviceAvatarBadge } from "@/components/ui/DeviceAvatarBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { HubClaimSection } from "@/features/thiet-bi/HubClaimSection";
import { HubStepperRow } from "@/features/thiet-bi/HubStepperRow";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatOfflineElapsedVi, formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";

interface HubDeviceCardProps {
  householdId: number;
  timezone: string;
  hub: HubOverview | null;
  scannedSerial?: string;
  scannedPin?: string;
  embedded?: boolean;
  onChanged: () => Promise<void>;
  onSaved?: () => void;
  onOpenHubScanner: () => void;
  onOpenBleProvision: (serialCode?: string) => void;
}

export function HubDeviceCard({
  householdId,
  timezone,
  hub,
  scannedSerial,
  scannedPin,
  embedded = false,
  onChanged,
  onSaved,
  onOpenHubScanner,
  onOpenBleProvision,
}: HubDeviceCardProps) {
  const { colors } = useLumoTheme();
  const [volume, setVolume] = useState(hub?.speaker_volume ?? 80);
  const [brightness, setBrightness] = useState(hub?.led_brightness ?? 70);
  const [graceSec, setGraceSec] = useState(hub?.grace_period_sec ?? 20);
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selfTestSent, setSelfTestSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const selfTestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (selfTestTimerRef.current) clearTimeout(selfTestTimerRef.current);
  }, []);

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
    setErrorMsg(null);
    try {
      await apiClient.patchHubSettings(hub.id, parsed.data);
      await onChanged();
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa lưu được.");
    } finally {
      setBusy(false);
    }
  };

  const handleSelfTest = async () => {
    if (!hub) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.selfTestHub(hub.id);
      setSelfTestSent(true);
      if (selfTestTimerRef.current) clearTimeout(selfTestTimerRef.current);
      selfTestTimerRef.current = setTimeout(() => setSelfTestSent(false), 2000);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Hub ngoại tuyến.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnclaim = async () => {
    if (!hub) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.unclaimHub(hub.id);
      setConfirmUnclaim(false);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Hub.");
    } finally {
      setBusy(false);
    }
  };

  const offlineLabel = hub && !hubOnline ? formatOfflineElapsedVi(hub.last_heartbeat_at) : null;

  const content = (
    <View style={{ gap: 0 }}>
      <View
        style={{
          paddingBottom: 12,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        <DeviceAvatarBadge
          source={hub ? require("../../../assets/images/hub-front-hero.webp") : require("../../../assets/images/setup-qr-pairing.webp")}
          accessibilityLabel={hub ? "LUMO Hub" : "Mã QR LUMO Hub"}
          status={!hub ? "offline" : hubOnline ? "online" : "offline"}
          offlineLabel={offlineLabel}
          dimmed={!hub || !hubOnline}
          size={46}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          {!embedded ? <AppText variant="h2">LUMO Hub</AppText> : null}
          {hub ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                {hubOnline ? <Wifi size={13} color={colors.safeInk} /> : <WifiOff size={13} color={colors.textMuted} />}
                <AppText variant="caption" color={hubOnline ? colors.safeInk : colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {`${hubOnline ? wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm) : "Ngoại tuyến"}${hub.last_heartbeat_at ? ` · ${formatTimeHHMM(hub.last_heartbeat_at, timezone)}` : ""}`}
                </AppText>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {hub.is_charging_ac ? <Zap size={12} color={colors.powerInk} /> : <Battery size={12} color={colors.warnInk} />}
                  <AppText variant="caption" color={colors.textSecondary} style={{ fontSize: 11.5 }}>
                    {hub.is_charging_ac ? `Cắm điện ${hub.battery_pct ?? "--"}%` : `Pin ${hub.battery_pct ?? "--"}%`}
                  </AppText>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {hub.mic_muted_hw ? <MicOff size={12} color={colors.offline} /> : <Mic size={12} color={colors.safeInk} />}
                  <AppText variant="caption" color={colors.textSecondary} style={{ fontSize: 11.5 }}>
                    {hub.mic_muted_hw ? "Mic tắt" : "Mic bật"}
                  </AppText>
                </View>
              </View>
            </>
          ) : (
            <AppText variant="secondary">Quét QR hoặc nhập mã đáy thiết bị.</AppText>
          )}
        </View>
      </View>

      {hub ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
          <View>
            <HubStepperRow
              icon={<Volume2 size={16} color={colors.accentInk} />}
              label="Âm lượng"
              valueText={`${volume}%`}
              disableMinus={volume <= 0}
              disablePlus={volume >= 100}
              onMinus={() => setVolume((v) => Math.max(0, v - 10))}
              onPlus={() => setVolume((v) => Math.min(100, v + 10))}
            />
            <HubStepperRow
              divided
              icon={<Sun size={16} color={colors.accentInk} />}
              label="Đèn Halo"
              valueText={`${brightness}%`}
              disableMinus={brightness <= 0}
              disablePlus={brightness >= 100}
              onMinus={() => setBrightness((v) => Math.max(0, v - 10))}
              onPlus={() => setBrightness((v) => Math.min(100, v + 10))}
            />
            <HubStepperRow
              divided
              icon={<Timer size={16} color={colors.accentInk} />}
              label="Hủy báo rơi"
              valueText={`${graceSec}s`}
              disableMinus={graceSec <= 10}
              disablePlus={graceSec >= 30}
              onMinus={() => setGraceSec((v) => Math.max(10, v - 5))}
              onPlus={() => setGraceSec((v) => Math.min(30, v + 5))}
            />
          </View>

          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
            {!confirmUnclaim ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <TouchButton size="sm" variant="ghost" disabled={busy} onPress={() => setConfirmUnclaim(true)}>
                  <AppText variant="caption" color={colors.dangerInk} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>Gỡ Hub</AppText>
                </TouchButton>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <TouchButton size="sm" variant="secondary" icon={<Bluetooth size={15} color={colors.accentInk} />} onPress={() => onOpenBleProvision(hub.serial_code)}>
                    Wi-Fi BLE
                  </TouchButton>
                  <TouchButton
                    size="sm"
                    variant="secondary"
                    disabled={busy || !hubOnline}
                    icon={selfTestSent ? <Check size={15} color={colors.safeInk} /> : <Volume2 size={15} color={colors.accentInk} />}
                    onPress={() => void handleSelfTest()}
                  >
                    {selfTestSent ? "Đã gửi" : "Thử Hub"}
                  </TouchButton>
                  <TouchButton size="sm" loading={busy} onPress={() => void handleSaveSettings()}>
                    Lưu
                  </TouchButton>
                </View>
              </View>
            ) : (
              <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10, gap: 8 }}>
                <AppText variant="label" color={colors.dangerInk}>Gỡ Hub khỏi nhà này?</AppText>
                <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                  <TouchButton variant="secondary" size="sm" disabled={busy} onPress={() => setConfirmUnclaim(false)}>
                    Hủy
                  </TouchButton>
                  <TouchButton variant="danger" size="sm" loading={busy} onPress={() => void handleUnclaim()}>
                    Gỡ
                  </TouchButton>
                </View>
              </View>
            )}
          </View>
        </View>
      ) : (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
          <HubClaimSection
            householdId={householdId}
            initialSerial={scannedSerial}
            initialPin={scannedPin}
            onClaimed={onChanged}
            onOpenScanner={onOpenHubScanner}
            onOpenBleProvision={onOpenBleProvision}
            onError={setErrorMsg}
          />
        </View>
      )}

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10, marginTop: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>
            {errorMsg}
          </AppText>
        </View>
      ) : null}
    </View>
  );

  return embedded ? content : <SurfaceCard>{content}</SurfaceCard>;
}