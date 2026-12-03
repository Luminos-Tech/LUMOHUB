import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { MessageSquareHeart, Phone, QrCode, SlidersHorizontal, Users } from "lucide-react-native";
import { type ElderRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { dialPhoneSafe } from "@/lib/dial-phone";

interface HeroQuickDockProps {
  hasHub: boolean;
  hubStale: boolean;
  callableElder: ElderRead | undefined;
  neighborPhone: string | undefined;
  neighborName: string;
  onSpeakClick: () => void;
  onOpenHubSheet?: () => void;
}

export function HeroQuickDock({
  hasHub,
  hubStale,
  callableElder,
  neighborPhone,
  neighborName,
  onSpeakClick,
  onOpenHubSheet,
}: HeroQuickDockProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();

  const dialTarget = callableElder?.phone?.trim()
    ? callableElder.phone.trim().replace(/\s+/g, "")
    : hubStale && neighborPhone
      ? neighborPhone.replace(/\s+/g, "")
      : null;

  const callLabel = callableElder
    ? `Gọi ${callableElder.display_name}`
    : hubStale && neighborPhone
      ? `Nhờ ${neighborName}`
      : "Ba Mẹ";

  return (
    <View
      style={{
        backgroundColor: colors.heroTray,
        borderRadius: 20,
        padding: 6,
        flexDirection: "row",
        gap: 6,
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={hasHub ? onSpeakClick : () => router.push("/(tabs)/quet-ma")}
        style={{
          flex: 1.15,
          minWidth: 0,
          minHeight: 44,
          borderRadius: 14,
          backgroundColor: colors.warmPop,
          paddingHorizontal: 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
        }}
      >
        {hasHub ? (
          <MessageSquareHeart size={15} color={colors.warmPopInk} />
        ) : (
          <QrCode size={15} color={colors.warmPopInk} />
        )}
        <AppText
          variant="caption"
          color={colors.warmPopInk}
          numberOfLines={1}
          style={{ fontFamily: "BeVietnamPro_700Bold", fontSize: 12.5, flexShrink: 1 }}
        >
          {hasHub ? "Nói qua Hub" : "Ghép Hub"}
        </AppText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (dialTarget) {
            void dialPhoneSafe(dialTarget).catch(() => {});
          } else {
            router.push("/(tabs)/gia-dinh");
          }
        }}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 44,
          borderRadius: 14,
          backgroundColor: colors.heroSurface,
          paddingHorizontal: 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
        }}
      >
        {dialTarget ? (
          <Phone size={14} color={colors.heroSafe} />
        ) : (
          <Users size={14} color={colors.heroAccent} />
        )}
        <AppText
          variant="caption"
          color={colors.heroText}
          numberOfLines={1}
          style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12.5, flexShrink: 1 }}
        >
          {callLabel}
        </AppText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => onOpenHubSheet?.()}
        style={{
          flex: 0.9,
          minWidth: 0,
          minHeight: 44,
          borderRadius: 14,
          backgroundColor: colors.heroSurface,
          paddingHorizontal: 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
        }}
      >
        <SlidersHorizontal size={14} color={colors.heroPower} />
        <AppText
          variant="caption"
          color={colors.heroText}
          numberOfLines={1}
          style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12.5, flexShrink: 1 }}
        >
          {hasHub ? "Cài Hub" : "Nhập mã"}
        </AppText>
      </Pressable>
    </View>
  );
}
