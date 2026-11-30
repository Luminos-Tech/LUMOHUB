import React, { useEffect, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import {
  BatteryCharging,
  BatteryMedium,
  BatteryWarning,
  Bluetooth,
  Cpu,
  Mic,
  MicOff,
  Plus,
  QrCode,
  SlidersHorizontal,
  Volume2,
  Wifi,
  WifiOff,
} from "lucide-react-native";
import {
  isHubHeartbeatStale,
  LUMO_COLORS,
  LUMO_RADIUS,
  type OverviewResponse,
  type WearMode,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { BandCompanionCard } from "@/features/binh-an/BandCompanionCard";
import { BatteryRingBadge } from "@/features/binh-an/BatteryRingBadge";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatTimeHHMM } from "@/lib/format";

interface DevicesCompanionPanelProps {
  overview: OverviewResponse;
  onOpenHubSheet: () => void;
  onManageBands: () => void;
  onHardwareChanged: () => Promise<void>;
}

export function DevicesCompanionPanel({
  overview,
  onOpenHubSheet,
  onManageBands,
  onHardwareChanged,
}: DevicesCompanionPanelProps) {
  const router = useRouter();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const hub = overview.hub;
  const bands = overview.bands;
  const tz = overview.household.timezone;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));

  const hubImage = !hub
    ? require("../../../assets/images/setup-qr-pairing.webp")
    : overview.active_incident?.status === "open"
      ? require("../../../assets/images/hub-halo-red.webp")
      : overview.active_incident?.status === "checking" || !hub.is_charging_ac || !overview.today_checkin
        ? require("../../../assets/images/hub-halo-amber.webp")
        : require("../../../assets/images/hub-front-hero.webp");

  const handleSelfTest = async () => {
    if (!hub) return;
    setBusyKey("self-test");
    setFeedback(null);
    try {
      await apiClient.selfTestHub(hub.id);
      setFeedback({ type: "ok", msg: "Đã gửi lệnh nháy đèn Halo & thử loa xuống Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Hub hiện ngoại tuyến, chưa thể thử loa." });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleWearMode = async (bandId: number, current: WearMode) => {
    const next: WearMode = current === "wrist_band" ? "chest_pendant" : "wrist_band";
    setBusyKey(`band-${bandId}`);
    setFeedback(null);
    try {
      await apiClient.patchBand(bandId, { wear_mode: next });
      await onHardwareChanged();
      setFeedback({
        type: "ok",
        msg: next === "chest_pendant" ? "Đã đổi sang Dây chuyền đeo cổ." : "Đã đổi sang Vòng cổ tay.",
      });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới đổi được kiểu đeo." });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
          <Cpu size={17} color={LUMO_COLORS.accent} />
          <AppText variant="h2" numberOfLines={1}>Thiết bị tại nhà</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          hitSlop={4}
          onPress={() => router.push("/(tabs)/quet-ma")}
          style={{
            minHeight: 36,
            borderRadius: LUMO_RADIUS.button,
            backgroundColor: LUMO_COLORS.accentSoft,
            paddingHorizontal: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
          }}
        >
          <QrCode size={14} color={LUMO_COLORS.accent} />
          <AppText variant="caption" color={LUMO_COLORS.accent} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
            Quét QR
          </AppText>
        </Pressable>
      </View>

      {hub ? (
        <SurfaceCard elevated style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={hubImage}
              accessibilityLabel="LUMO Hub v2 không màn hình"
              style={{ width: 56, height: 56, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: LUMO_COLORS.border, backgroundColor: LUMO_COLORS.surface }}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <AppText variant="label">LUMO Hub v2</AppText>
                <StatusBadge tone={hubOnline ? "safe" : "offline"} label={hubOnline ? "Trực tuyến" : "Ngoại tuyến"} />
              </View>
              <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
                {hub.serial_code} · {hub.last_heartbeat_at ? `Nhịp ${formatTimeHHMM(hub.last_heartbeat_at, tz)}` : "Chưa có nhịp"}
              </AppText>
            </View>
            <BatteryRingBadge pct={hub.battery_pct} charging={hub.is_charging_ac} size={48} />
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: LUMO_RADIUS.pill, borderWidth: 1, borderColor: LUMO_COLORS.border, backgroundColor: LUMO_COLORS.surface, paddingHorizontal: 8, paddingVertical: 3 }}>
              {hub.is_charging_ac ? <BatteryCharging size={13} color={LUMO_COLORS.safe} /> : hub.battery_pct !== null && hub.battery_pct < 25 ? <BatteryWarning size={13} color={LUMO_COLORS.danger} /> : <BatteryMedium size={13} color={LUMO_COLORS.warn} />}
              <AppText variant="caption">{hub.is_charging_ac ? "Điện AC · 1S2P" : "Pin dự phòng 1S2P"}</AppText>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: LUMO_RADIUS.pill, borderWidth: 1, borderColor: LUMO_COLORS.border, backgroundColor: LUMO_COLORS.surface, paddingHorizontal: 8, paddingVertical: 3 }}>
              {hubOnline ? <Wifi size={13} color={LUMO_COLORS.safe} /> : <WifiOff size={13} color={LUMO_COLORS.offline} />}
              <AppText variant="caption">
                {hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"}
                {typeof hub.rssi_dbm === "number" ? ` · ${hub.rssi_dbm} dBm` : ""}
              </AppText>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: LUMO_RADIUS.pill, borderWidth: 1, borderColor: LUMO_COLORS.border, backgroundColor: LUMO_COLORS.surface, paddingHorizontal: 8, paddingVertical: 3 }}>
              {hub.mic_muted_hw ? <MicOff size={13} color={LUMO_COLORS.offline} /> : <Mic size={13} color={LUMO_COLORS.safe} />}
              <AppText variant="caption">{hub.mic_muted_hw ? "Mic tắt GPIO38" : "Mic đang bật"}</AppText>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: LUMO_COLORS.border, paddingTop: 10 }}>
            <TouchButton
              variant="secondary"
              size="sm"
              style={{ flex: 1, minHeight: 40 }}
              disabled={!hubOnline || busyKey === "self-test"}
              loading={busyKey === "self-test"}
              icon={<Volume2 size={15} color={LUMO_COLORS.accent} />}
              onPress={() => void handleSelfTest()}
            >
              Thử Loa & Đèn
            </TouchButton>
            <TouchButton
              variant="ghost"
              size="sm"
              style={{ flex: 1, minHeight: 40 }}
              icon={<SlidersHorizontal size={15} color={LUMO_COLORS.textSecondary} />}
              onPress={onOpenHubSheet}
            >
              Cài đặt Hub
            </TouchButton>
          </View>
        </SurfaceCard>
      ) : (
        <SurfaceCard elevated style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={require("../../../assets/images/setup-qr-pairing.webp")}
              accessibilityLabel="Tem QR dưới đáy LUMO Hub v2"
              style={{ width: 56, height: 56, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: LUMO_COLORS.border }}
            />
            <AppText variant="secondary" style={{ flex: 1 }}>
              Quét tem QR dưới đáy LUMO Hub để theo dõi nguồn điện, pin và điểm danh cùng ba mẹ.
            </AppText>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton size="sm" style={{ flex: 1, minHeight: 40 }} icon={<QrCode size={15} color={LUMO_COLORS.surface} />} onPress={() => router.push("/(tabs)/quet-ma")}>
              Quét QR ghép Hub
            </TouchButton>
            <TouchButton variant="secondary" size="sm" style={{ minHeight: 40 }} onPress={onOpenHubSheet}>Nhập tay</TouchButton>
          </View>
        </SurfaceCard>
      )}

      {hub ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Bluetooth size={14} color={LUMO_COLORS.accent} />
              <AppText variant="caption" color={LUMO_COLORS.textMuted}>KẾT NỐI BLE TỪ HUB · {bands.length}/2 VÒNG</AppText>
            </View>
            {bands.length > 0 ? (
              <Pressable accessibilityRole="button" hitSlop={6} onPress={onManageBands} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 6 }}>
                <AppText variant="label" color={LUMO_COLORS.accent} style={{ fontSize: 13 }}>Quản lý</AppText>
              </Pressable>
            ) : null}
          </View>

          {bands.map((band) => (
            <BandCompanionCard
              key={band.id}
              band={band}
              busy={busyKey === `band-${band.id}`}
              onToggleWearMode={(id, cur) => void handleToggleWearMode(id, cur)}
              onManageBands={onManageBands}
            />
          ))}

          {bands.length < 2 ? (
            <TouchButton variant="secondary" size="sm" style={{ minHeight: 40 }} icon={<Plus size={15} color={LUMO_COLORS.accent} />} onPress={() => router.push("/(tabs)/quet-ma")}>
              Quét QR thêm vòng đeo LUMO Band
            </TouchButton>
          ) : null}
        </View>
      ) : null}

      {feedback ? (
        <AppText variant="caption" color={feedback.type === "ok" ? LUMO_COLORS.safe : LUMO_COLORS.danger}>
          {feedback.msg}
        </AppText>
      ) : null}
    </SurfaceCard>
  );
}
