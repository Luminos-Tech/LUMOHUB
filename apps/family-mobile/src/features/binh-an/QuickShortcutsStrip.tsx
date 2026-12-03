import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarClock, Mic, Users, Watch } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

interface QuickShortcutsStripProps {
  voicesCount: number;
  enabledSchedules: number;
  bandsCount: number;
  eldersCount: number;
  onOpenBandSheet: () => void;
}

export function QuickShortcutsStrip({
  voicesCount,
  enabledSchedules,
  bandsCount,
  eldersCount,
  onOpenBandSheet,
}: QuickShortcutsStripProps) {
  const router = useRouter();
  const { colors, isDark } = useLumoTheme();

  const tiles = [
    {
      key: "voices",
      label: "Lời nhắn",
      sub: `${voicesCount}/4`,
      bg: colors.warmSoft,
      fg: colors.warmInk,
      icon: <Mic size={18} color={colors.warmInk} />,
      onPress: () => router.push("/(tabs)/loi-nhan"),
    },
    {
      key: "schedules",
      label: "Lịch nhắc",
      sub: `${enabledSchedules} bật`,
      bg: colors.plumSoft,
      fg: colors.plumInk,
      icon: <CalendarClock size={18} color={colors.plumInk} />,
      onPress: () => router.push("/(tabs)/lich-nhac"),
    },
    {
      key: "bands",
      label: "Band",
      sub: `${bandsCount}/2`,
      bg: colors.accentSoft,
      fg: colors.accentInk,
      icon: <Watch size={18} color={colors.accentInk} />,
      onPress: onOpenBandSheet,
    },
    {
      key: "family",
      label: "Gia đình",
      sub: `${eldersCount} hồ sơ`,
      bg: colors.safeSoft,
      fg: colors.safeInk,
      icon: <Users size={18} color={colors.safeInk} />,
      onPress: () => router.push("/(tabs)/gia-dinh"),
    },
  ] as const;

  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {tiles.map((t) => (
        <Pressable
          key={t.key}
          accessibilityRole="button"
          accessibilityLabel={`${t.label}: ${t.sub}`}
          onPress={t.onPress}
          style={{
            flex: 1,
            minWidth: 0,
            backgroundColor: colors.surface,
            borderRadius: LUMO_RADIUS.card,
            borderWidth: 1,
            borderColor: colors.border,
            paddingVertical: 10,
            paddingHorizontal: 4,
            alignItems: "center",
            gap: 5,
            shadowColor: colors.text,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: isDark ? 0.25 : 0.05,
            shadowRadius: 10,
            elevation: isDark ? 2 : 1,
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: LUMO_RADIUS.pill,
              backgroundColor: t.bg,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {t.icon}
          </View>
          <AppText variant="caption" color={colors.text} numberOfLines={1} style={{ fontFamily: "BeVietnamPro_700Bold", fontSize: 11.5 }}>
            {t.label}
          </AppText>
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ fontFamily: "Manrope_600SemiBold", fontSize: 10.5 }}>
            {t.sub}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}
