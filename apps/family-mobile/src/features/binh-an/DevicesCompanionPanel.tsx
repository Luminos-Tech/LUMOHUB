import { useNowTick } from "@/lib/use-now-tick";
import React, { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import {
  Cpu,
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
  const nowMs = useNowTick();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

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
      setFeedback({ type: "ok", msg: "Đã gửi lệnh thử loa & đèn Halo." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Hub ngoại tuyến. Kiểm tra điện hoặc Wi-Fi." });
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
        msg: next === "chest_pendant" ? "Đã đổi sang Band đeo cổ." : "Đã đổi sang Band đeo tay.",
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
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Cpu size={17} color={colors.accentInk} />
          <AppText variant="h2" numberOfLines={1} style={{ flexShrink: 1 }}>Thiết bị tại nhà</AppText>
        </View>
        <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"], flexShrink: 0 }}>
          {hub ? `1 Hub · ${bands.length}/2 Band` : "Chưa ghép"}
        </AppText>
      </View>

      {hub ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={hubImage}
              accessibilityLabel="LUMO Hub tại nhà ba mẹ"
              style={{ width: 52, height: 52, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted, flexShrink: 0, opacity: hubOnline ? 1 : 0.72 }}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <AppText variant="label">LUMO Hub</AppText>
                <StatusBadge tone={hubOnline ? "safe" : "offline"} label={hubOnline ? "Trực tuyến" : "Ngoại tuyến"} />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                {hubOnline ? <Wifi size={13} color={colors.safeInk} /> : <WifiOff size={13} color={colors.textMuted} />}
                <AppText
                  variant="caption"
                  color={hubOnline ? colors.safeInk : colors.textMuted}
                  numberOfLines={1}
                  style={{ flexShrink: 1, fontFamily: hubOnline ? "BeVietnamPro_600SemiBold" : "BeVietnamPro_500Medium" }}
                >
                  {hubOnline ? wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm) : "Mất tín hiệu"}
                  {hub.last_heartbeat_at ? ` · ${formatTimeHHMM(hub.last_heartbeat_at, tz)}` : ""}
                </AppText>
              </View>
            </View>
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
              Thử Hub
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
              style={{ width: 52, height: 52, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted, flexShrink: 0 }}
            />
            <AppText variant="secondary" style={{ flex: 1, minWidth: 0 }}>
              Quét mã QR dưới đáy LUMO Hub để kết nối.
            </AppText>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton size="sm" style={{ flex: 1 }} icon={<QrCode size={15} color={colors.onAccent} />} onPress={() => router.push("/(tabs)/quet-ma")}>
              Quét mã QR
            </TouchButton>
            <TouchButton variant="secondary" size="sm" style={{ flexShrink: 0 }} onPress={onOpenHubSheet}>
              Nhập mã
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
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <AppText variant="label" style={{ flex: 1, minWidth: 0 }}>
                Thêm LUMO Band
              </AppText>
              <View style={{ flexDirection: "row", gap: 8, flexShrink: 0 }}>
                <TouchButton size="sm" icon={<Plus size={14} color={colors.onAccent} />} onPress={() => router.push("/(tabs)/quet-ma")}>
                  Quét mã
                </TouchButton>
                <TouchButton variant="secondary" size="sm" onPress={onManageBands}>
                  Nhập mã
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
