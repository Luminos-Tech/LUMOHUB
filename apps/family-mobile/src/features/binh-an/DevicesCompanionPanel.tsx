import React, { useEffect, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import {
  BatteryCharging,
  BatteryMedium,
  BatteryWarning,
  Cpu,
  MicOff,
  Plus,
  QrCode,
  SlidersHorizontal,
  Volume2,
  Watch,
  Wifi,
  WifiOff,
} from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_RADIUS, type OverviewResponse, type WearMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { BandCompanionCard } from "@/features/binh-an/BandCompanionCard";
import { BatteryRingBadge } from "@/features/binh-an/BatteryRingBadge";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";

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
  const { colors } = useLumoTheme();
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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh nháy đèn Halo & phát thử âm thanh lên Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Hub hiện ngoại tuyến, chưa thể thử âm thanh." });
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
        msg: next === "chest_pendant" ? "Đã chuyển sang Band đeo cổ." : "Đã chuyển sang Band đeo tay.",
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
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7, minWidth: 0 }}>
            <Cpu size={17} color={colors.accentInk} />
            <AppText variant="h2" numberOfLines={1} style={{ flexShrink: 1 }}>Thiết bị tại nhà</AppText>
          </View>
          <AppText variant="caption" color={colors.textMuted}>
            {hub ? `1 Hub · ${bands.length}/2 Band` : "Chưa ghép thiết bị"}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          hitSlop={4}
          onPress={() => router.push("/(tabs)/quet-ma")}
          style={{
            minHeight: 38,
            flexShrink: 0,
            borderRadius: LUMO_RADIUS.button,
            backgroundColor: colors.accentSoft,
            paddingHorizontal: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
          }}
        >
          <QrCode size={14} color={colors.accentInk} />
          <AppText variant="caption" color={colors.accentInk} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
            Quét QR
          </AppText>
        </Pressable>
      </View>

      {hub ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={hubImage}
              accessibilityLabel="LUMO Hub tại nhà ba mẹ"
              style={{ width: 56, height: 56, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted, flexShrink: 0 }}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <AppText variant="label">LUMO Hub</AppText>
                <StatusBadge tone={hubOnline ? "safe" : "offline"} label={hubOnline ? "Trực tuyến" : "Ngoại tuyến"} />
              </View>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                {hub.last_heartbeat_at
                  ? hubOnline
                    ? `Cập nhật lúc ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
                    : `Mất kết nối từ ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
                  : "Chưa có tín hiệu"}
              </AppText>
            </View>
            <BatteryRingBadge pct={hub.battery_pct} charging={hub.is_charging_ac} size={50} />
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              {hub.is_charging_ac ? <BatteryCharging size={14} color={colors.safeInk} /> : hub.battery_pct !== null && hub.battery_pct < 25 ? <BatteryWarning size={14} color={colors.dangerInk} /> : <BatteryMedium size={14} color={colors.warnInk} />}
              <AppText variant="caption" color={colors.textSecondary}>{hub.is_charging_ac ? "Đang cắm điện" : "Pin dự phòng"}</AppText>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              {hubOnline ? <Wifi size={14} color={colors.safeInk} /> : <WifiOff size={14} color={colors.offline} />}
              <AppText variant="caption" color={colors.textSecondary}>{wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)}</AppText>
            </View>
            {hub.mic_muted_hw ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <MicOff size={14} color={colors.offline} />
                <AppText variant="caption" color={colors.text}>Mic đang tắt</AppText>
              </View>
            ) : null}
          </View>

          <View style={{ flexDirection: "row", gap: 8, paddingTop: 2 }}>
            <TouchButton
              variant="secondary"
              size="sm"
              style={{ flex: 1 }}
              disabled={!hubOnline || busyKey === "self-test"}
              loading={busyKey === "self-test"}
              icon={<Volume2 size={15} color={colors.accentInk} />}
              onPress={() => void handleSelfTest()}
            >
              Thử loa & Đèn
            </TouchButton>
            <TouchButton
              variant="secondary"
              size="sm"
              style={{ flex: 1 }}
              icon={<SlidersHorizontal size={15} color={colors.textSecondary} />}
              onPress={onOpenHubSheet}
            >
              Cài đặt Hub
            </TouchButton>
          </View>
        </View>
      ) : (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={require("../../../assets/images/setup-qr-pairing.webp")}
              accessibilityLabel="Tem QR dưới đáy LUMO Hub"
              style={{ width: 56, height: 56, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted, flexShrink: 0 }}
            />
            <AppText variant="secondary" style={{ flex: 1, minWidth: 0 }}>
              Quét mã QR dưới đáy LUMO Hub để theo dõi nguồn điện, pin và điểm danh cùng ba mẹ.
            </AppText>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton size="sm" style={{ flex: 1 }} icon={<QrCode size={15} color={colors.onAccent} />} onPress={() => router.push("/(tabs)/quet-ma")}>
              Quét QR ghép Hub
            </TouchButton>
            <TouchButton variant="secondary" size="sm" style={{ flexShrink: 0 }} onPress={onOpenHubSheet}>
              Nhập mã tay
            </TouchButton>
          </View>
        </View>
      )}

      {hub ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Watch size={14} color={colors.accentInk} />
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flexShrink: 1 }}>
                LUMO BAND · {bands.length}/2
              </AppText>
            </View>
            {bands.length > 0 ? (
              <Pressable accessibilityRole="button" hitSlop={6} onPress={onManageBands} style={{ minHeight: 36, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, flexShrink: 0 }}>
                <SlidersHorizontal size={13} color={colors.accentInk} />
                <AppText variant="label" color={colors.accentInk} style={{ fontSize: 13 }}>Quản lý</AppText>
              </Pressable>
            ) : null}
          </View>

          {bands.map((band, idx) => (
            <BandCompanionCard
              key={band.id}
              band={band}
              busy={busyKey === `band-${band.id}`}
              showDivider={idx > 0}
              onToggleWearMode={(id, cur) => void handleToggleWearMode(id, cur)}
              onManageBands={onManageBands}
            />
          ))}

          {bands.length < 2 ? (
            <View
              style={{
                borderRadius: LUMO_RADIUS.subcard,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: colors.borderStrong,
                padding: 12,
                gap: 10,
              }}
            >
              <View style={{ gap: 2 }}>
                <AppText variant="label">Thêm LUMO Band</AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  Quét mã QR trên hộp Band hoặc nhập mã thủ công để theo dõi cho người thân thứ hai.
                </AppText>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchButton size="sm" style={{ flex: 1 }} icon={<Plus size={14} color={colors.onAccent} />} onPress={() => router.push("/(tabs)/quet-ma")}>
                  Quét QR
                </TouchButton>
                <TouchButton variant="secondary" size="sm" style={{ flex: 1 }} onPress={onManageBands}>
                  Nhập tay
                </TouchButton>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {feedback ? (
        <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
          {feedback.msg}
        </AppText>
      ) : null}
    </SurfaceCard>
  );
}
