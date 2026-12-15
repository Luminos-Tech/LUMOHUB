import { useNowTick } from "@/lib/use-now-tick";
import React from "react";
import { Image, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import {
  Battery,
  Cpu,
  MessageSquareHeart,
  QrCode,
  Settings,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_RADIUS, type OverviewResponse } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { DeviceAvatarBadge, type DevicePresenceStatus } from "@/components/ui/DeviceAvatarBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { BandCompanionCard } from "@/features/binh-an/BandCompanionCard";
import { formatOfflineElapsedVi, formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";

interface DevicesCompanionPanelProps {
  overview: OverviewResponse;
  onSpeakClick: () => void;
  onOpenHubSheet: () => void;
  onManageBands: () => void;
}

export function DevicesCompanionPanel({
  overview,
  onSpeakClick,
  onOpenHubSheet,
  onManageBands,
}: DevicesCompanionPanelProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const nowMs = useNowTick();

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

  const hubPresence: DevicePresenceStatus = overview.active_incident
    ? "alert"
    : hubOnline
      ? "online"
      : "offline";
  const hubOfflineLabel = !hubOnline && hub
    ? formatOfflineElapsedVi(hub.last_heartbeat_at, nowMs)
    : null;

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
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 11 }}>
            <DeviceAvatarBadge
              source={hubImage}
              accessibilityLabel="LUMO Hub tại nhà ba mẹ"
              status={hubPresence}
              offlineLabel={hubOfflineLabel}
              dimmed={!hubOnline}
              size={68}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 4, paddingTop: 2 }}>
              <AppText variant="label" numberOfLines={1}>LUMO Hub</AppText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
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
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {hub.is_charging_ac ? (
                  <>
                    <Zap size={13} color={colors.safeInk} />
                    <AppText variant="caption" color={colors.safeInk} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
                      {`Cắm điện${hub.battery_pct !== null ? ` · ${hub.battery_pct}%` : ""}`}
                    </AppText>
                  </>
                ) : (
                  <>
                    <Battery size={13} color={colors.textSecondary} />
                    <AppText variant="caption" color={colors.textSecondary}>
                      {hub.battery_pct !== null ? `Pin ${hub.battery_pct}%` : "Dùng pin"}
                    </AppText>
                  </>
                )}
              </View>
            </View>
            <View style={{ alignItems: "flex-end", gap: 6, flexShrink: 0 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cài đặt LUMO Hub"
                hitSlop={8}
                onPress={onOpenHubSheet}
                style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center" }}
              >
                <Settings size={18} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Nói qua Hub"
                onPress={onSpeakClick}
                style={{
                  minHeight: 30,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: colors.warmPop,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <MessageSquareHeart size={13} color={colors.warmPopInk} />
                <AppText variant="caption" color={colors.warmPopInk} style={{ fontFamily: "BeVietnamPro_700Bold", fontSize: 11.5 }}>
                  Nói qua Hub
                </AppText>
              </Pressable>
            </View>
          </View>
        </View>
      ) : (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={require("../../../assets/images/setup-qr-pairing.webp")}
              accessibilityLabel="Tem QR dưới đáy LUMO Hub"
              style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.bgMuted, flexShrink: 0 }}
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
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
          {bands.length > 0 ? (
            bands.map((band, idx) => (
              <BandCompanionCard
                key={band.id}
                band={band}
                hubOnline={hubOnline}
                hubLastHeartbeatAt={hub.last_heartbeat_at}
                activeIncidentType={overview.active_incident?.incident_type}
                nowMs={nowMs}
                showDivider={idx > 0}
                showSettingsButton={idx === 0}
                onManageBands={onManageBands}
              />
            ))
          ) : (
            <View style={{ paddingTop: 12, flexDirection: "row", alignItems: "flex-start", gap: 11 }}>
              <DeviceAvatarBadge
                source={require("../../../assets/images/band-wrist.webp")}
                accessibilityLabel="LUMO Band chưa ghép"
                status="offline"
                dimmed
                size={68}
              />
              <Pressable onPress={onManageBands} style={{ flex: 1, minWidth: 0, gap: 4, paddingTop: 2 }}>
                <AppText variant="label" numberOfLines={1}>LUMO Band</AppText>
                <AppText variant="caption" color={colors.textMuted}>Chưa ghép vòng đeo</AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cài đặt LUMO Band"
                hitSlop={8}
                onPress={onManageBands}
                style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
              >
                <Settings size={17} color={colors.textSecondary} />
              </Pressable>
            </View>
          )}
        </View>
      ) : null}
    </SurfaceCard>
  );
}

