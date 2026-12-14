import React from "react";
import { Image, type ImageSourcePropType, View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

export type DevicePresenceStatus = "online" | "offline" | "alert";

interface DeviceAvatarBadgeProps {
  source: ImageSourcePropType;
  accessibilityLabel: string;
  status: DevicePresenceStatus;
  offlineLabel?: string | null;
  size?: number;
  dimmed?: boolean;
}

export function DeviceAvatarBadge({
  source,
  accessibilityLabel,
  status,
  offlineLabel,
  size = 64,
  dimmed = false,
}: DeviceAvatarBadgeProps) {
  const { colors } = useLumoTheme();

  return (
    <View style={{ width: size, height: size, position: "relative", flexShrink: 0 }}>
      <Image
        source={source}
        accessibilityLabel={accessibilityLabel}
        style={{
          width: size,
          height: size,
          borderRadius: 18,
          backgroundColor: colors.bgMuted,
          opacity: dimmed ? 0.72 : 1,
        }}
      />

      {status === "alert" ? (
        <View
          accessibilityLabel="Cảnh báo"
          style={{
            position: "absolute",
            right: -3,
            bottom: -3,
            width: 21,
            height: 21,
            borderRadius: 11,
            backgroundColor: colors.danger,
            borderWidth: 2.5,
            borderColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText
            variant="num"
            color={colors.onAccent}
            style={{ fontSize: 11, lineHeight: 13 }}
          >
            !
          </AppText>
        </View>
      ) : status === "online" ? (
        <View
          accessibilityLabel="Đang kết nối"
          style={{
            position: "absolute",
            right: -2,
            bottom: -2,
            width: 17,
            height: 17,
            borderRadius: 9,
            backgroundColor: colors.safe,
            borderWidth: 2.5,
            borderColor: colors.surface,
          }}
        />
      ) : offlineLabel ? (
        <View
          accessibilityLabel={`Ngoại tuyến ${offlineLabel}`}
          style={{
            position: "absolute",
            right: -4,
            bottom: -3,
            minWidth: 26,
            height: 19,
            borderRadius: 10,
            paddingHorizontal: 5,
            backgroundColor: colors.offlineBadgeBg,
            borderWidth: 2,
            borderColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText
            variant="num"
            color={colors.offlineBadgeFg}
            style={{ fontSize: 10, lineHeight: 12 }}
          >
            {offlineLabel}
          </AppText>
        </View>
      ) : (
        <View
          accessibilityLabel="Ngoại tuyến"
          style={{
            position: "absolute",
            right: -2,
            bottom: -2,
            width: 17,
            height: 17,
            borderRadius: 9,
            backgroundColor: colors.offline,
            borderWidth: 2.5,
            borderColor: colors.surface,
          }}
        />
      )}
    </View>
  );
}
