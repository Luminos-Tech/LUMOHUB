import React from "react";
import { View } from "react-native";
import { RefreshCw, WifiOff } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";

export function OfflineDegradedBanner() {
  const { colors } = useLumoTheme();
  const overview = useFamilyStore((s) => s.overview);
  const wsState = useFamilyStore((s) => s.wsState);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const lastSyncedAt = useFamilyStore((s) => s.lastSyncedAt);
  const loadingOverview = useFamilyStore((s) => s.loadingOverview);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);

  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";

  if (isOnlineBrowser && wsState === "connected") return null;
  if (!overview && isOnlineBrowser && wsState === "connecting") return null;

  let title = "Đang kết nối lại máy chủ";
  let detail = lastSyncedAt
    ? `Dữ liệu gần nhất lúc ${formatTimeHHMM(lastSyncedAt, tz)}.`
    : "Đang giữ liên lạc với máy chủ LUMO.";

  if (!isOnlineBrowser) {
    title = "Thiết bị đang mất mạng";
    detail = lastSyncedAt
      ? `Dữ liệu đệm lúc ${formatTimeHHMM(lastSyncedAt, tz)}.`
      : "Vui lòng kiểm tra Wi-Fi hoặc 4G.";
  }

  return (
    <View
      accessibilityRole="alert"
      style={{
        borderRadius: LUMO_RADIUS.card,
        backgroundColor: colors.warnSoft,
        padding: 14,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <WifiOff size={17} color={colors.warnInk} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" color={colors.text}>{title}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>{detail}</AppText>
        </View>
      </View>
      <TouchButton
        variant="secondary"
        size="sm"
        style={{ backgroundColor: colors.surface, alignSelf: "flex-start" }}
        loading={loadingOverview}
        disabled={!isOnlineBrowser}
        icon={<RefreshCw size={14} color={colors.text} />}
        onPress={() => void refreshOverview()}
      >
        Tải lại
      </TouchButton>
    </View>
  );
}

