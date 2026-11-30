import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { RefreshCw, WifiOff } from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";

export function OfflineDegradedBanner() {
  const overview = useFamilyStore((s) => s.overview);
  const wsState = useFamilyStore((s) => s.wsState);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const lastSyncedAt = useFamilyStore((s) => s.lastSyncedAt);
  const loadingOverview = useFamilyStore((s) => s.loadingOverview);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const hub = overview?.hub ?? null;
  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";
  const hubStale = hub
    ? !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs)
    : false;

  if (isOnlineBrowser && !hubStale && wsState === "connected") {
    return null;
  }
  if (!overview && isOnlineBrowser && wsState === "connecting") {
    return null;
  }

  let title = "Đang đồng bộ lại kết nối thời gian thực";
  let detail = lastSyncedAt
    ? `Dữ liệu gần nhất lúc ${formatTimeHHMM(lastSyncedAt, tz)}.`
    : "Đang giữ liên lạc với máy chủ LUMO.";

  if (!isOnlineBrowser) {
    title = "Điện thoại đang mất kết nối mạng";
    detail = lastSyncedAt
      ? `Đang hiển thị dữ liệu đệm từ ${formatTimeHHMM(lastSyncedAt, tz)}.`
      : "Vui lòng kiểm tra Wi-Fi hoặc 4G.";
  } else if (hub && hubStale) {
    const lastHb = formatTimeHHMM(hub.last_heartbeat_at, tz);
    title = "LUMO Hub tạm mất tín hiệu quá 5 phút";
    detail = hub.last_heartbeat_at
      ? `Tín hiệu cuối từ Hub lúc ${lastHb}. Kiểm tra nguồn điện hoặc Wi-Fi tại nhà ba mẹ.`
      : "Hub chưa gửi nhịp kết nối đầu tiên. Vui lòng kiểm tra Wi-Fi tại nhà.";
  }

  return (
    <View
      accessibilityRole="alert"
      style={{
        borderRadius: LUMO_RADIUS.subcard,
        borderWidth: 1,
        borderColor: LUMO_COLORS.warn,
        backgroundColor: LUMO_COLORS.warnSoft,
        padding: 12,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <WifiOff size={17} color={LUMO_COLORS.warn} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" color={LUMO_COLORS.text}>
            {title}
          </AppText>
          <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
            {detail}
          </AppText>
        </View>
      </View>
      <TouchButton
        variant="secondary"
        size="sm"
        loading={loadingOverview}
        disabled={!isOnlineBrowser}
        icon={<RefreshCw size={14} color={LUMO_COLORS.text} />}
        onPress={() => void refreshOverview()}
      >
        Cập nhật lại
      </TouchButton>
    </View>
  );
}
