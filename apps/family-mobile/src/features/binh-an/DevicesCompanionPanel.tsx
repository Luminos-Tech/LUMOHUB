import { useNowTick } from "@/lib/use-now-tick";
import React from "react";
import { Image, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import {
  Cpu,
  MessageSquareHeart,
  Plus,
  QrCode,
  Settings,
  Watch,
  Wifi,
  WifiOff,
} from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_RADIUS, type OverviewResponse } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { BandCompanionCard } from "@/features/binh-an/BandCompanionCard";
import { formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";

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
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <AppText variant="label">LUMO Hub</AppText>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: hubOnline ? colors.safeInk : colors.offline }} />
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cài đặt LUMO Hub"
              hitSlop={8}
              onPress={onOpenHubSheet}
              style={{ width: 38, height: 38, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
            >
              <Settings size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          <TouchButton
            variant="warm"
            size="sm"
            fullWidth
            icon={<MessageSquareHeart size={15} color={colors.warmPopInk} />}
            onPress={onSpeakClick}
          >
            Nói qua Hub
          </TouchButton>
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cài đặt LUMO Band"
                hitSlop={8}
                onPress={onManageBands}
                style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
              >
                <Settings size={17} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {bands.map((band, idx) => (
            <BandCompanionCard
              key={band.id}
              band={band}
              showDivider={idx > 0}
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
    </SurfaceCard>
  );
}

