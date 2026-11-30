import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronRight, Cpu, Mic, MicOff, Wifi, WifiOff } from "lucide-react-native";
import {
  isHubHeartbeatStale,
  LUMO_COLORS,
  type OverviewResponse,
  type VoiceRead,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { formatTimeHHMM } from "@/lib/format";

interface HomeHardwareGlanceCardProps {
  overview: OverviewResponse;
  voices: VoiceRead[];
}

export function HomeHardwareGlanceCard({
  overview,
  voices,
}: HomeHardwareGlanceCardProps) {
  const router = useRouter();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const hub = overview.hub;
  const tz = overview.household.timezone;
  const hubStale = hub ? !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs) : false;
  const hubOnline = Boolean(hub && !hubStale);

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Cpu size={18} color={LUMO_COLORS.accent} />
          <AppText variant="h2">Thiết bị tại nhà</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/(tabs)/thiet-bi")}
          style={{ minHeight: 44, justifyContent: "center", flexDirection: "row", alignItems: "center", gap: 2 }}
        >
          <AppText variant="label" color={LUMO_COLORS.accent}>
            Cài đặt
          </AppText>
          <ChevronRight size={16} color={LUMO_COLORS.accent} />
        </Pressable>
      </View>

      {hub ? (
        <SurfaceCard elevated style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <AppText variant="label">LUMO Hub ({hub.serial_code})</AppText>
              <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
                {hub.last_heartbeat_at
                  ? `Nhịp gần nhất ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
                  : "Chưa có nhịp kết nối"}
              </AppText>
            </View>
            <StatusBadge
              tone={hubOnline ? "safe" : "offline"}
              label={hubOnline ? "Trực tuyến" : "Ngoại tuyến"}
            />
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              {hubOnline ? (
                <Wifi size={14} color={LUMO_COLORS.safe} />
              ) : (
                <WifiOff size={14} color={LUMO_COLORS.offline} />
              )}
              <AppText variant="caption">{hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"}</AppText>
            </View>
            <AppText variant="caption">
              {hub.is_charging_ac ? `Điện AC · Pin ${hub.battery_pct ?? "--"}%` : `Pin 1S2P ${hub.battery_pct ?? "--"}%`}
            </AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              {hub.mic_muted_hw ? (
                <MicOff size={14} color={LUMO_COLORS.offline} />
              ) : (
                <Mic size={14} color={LUMO_COLORS.safe} />
              )}
              <AppText variant="caption">
                {hub.mic_muted_hw ? "Mic đang tắt cơ học" : "Mic đang bật"}
              </AppText>
            </View>
          </View>
        </SurfaceCard>
      ) : (
        <SurfaceCard elevated>
          <AppText variant="secondary">
            Chưa ghép nối LUMO Hub cho ngôi nhà. Chạm Cài đặt để nhập QR/Serial.
          </AppText>
        </SurfaceCard>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/(tabs)/loi-nhan")}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
      >
        <AppText variant="secondary">Lời nhắn giọng gia đình</AppText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <AppText variant="num" color={LUMO_COLORS.accent}>
            {voices.length}/4 ô
          </AppText>
          <ChevronRight size={16} color={LUMO_COLORS.accent} />
        </View>
      </Pressable>
    </SurfaceCard>
  );
}
