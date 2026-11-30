import React from "react";
import { Image, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Moon, Sun } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { useFamilyStore } from "@/store/family-store";

function initialsFromName(name: string | null | undefined): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "L";
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? "";
  if (parts.length === 1) return first.slice(0, 1).toUpperCase();
  return `${first.slice(0, 1)}${last.slice(0, 1)}`.toUpperCase();
}

interface MobileTopBarProps {
  title: string;
  subtitle?: string;
}

export function MobileTopBar({ title, subtitle }: MobileTopBarProps) {
  const router = useRouter();
  const { colors, isDark, toggleTheme } = useLumoTheme();
  const user = useFamilyStore((s) => s.user);

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
      }}
    >
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: LUMO_RADIUS.button,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
            padding: 4,
          }}
        >
          <Image
            source={require("../../../assets/images/logo-luminostech.png")}
            accessibilityLabel="Biểu tượng Luminos Tech"
            style={{ width: 26, height: 26 }}
            resizeMode="contain"
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="h1" numberOfLines={1}>{title}</AppText>
          {subtitle ? (
            <AppText variant="caption" numberOfLines={1} color={colors.textSecondary}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isDark ? "Chuyển giao diện sáng Luminos" : "Chuyển giao diện tối Sapphire"}
          hitSlop={4}
          onPress={toggleTheme}
          style={{
            width: 38,
            height: 38,
            borderRadius: LUMO_RADIUS.pill,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {isDark ? <Sun size={17} color={colors.warnInk} /> : <Moon size={17} color={colors.accentInk} />}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mở tài khoản cá nhân"
          hitSlop={4}
          onPress={() => router.push("/tai-khoan")}
          style={({ pressed }) => ({
            minWidth: 40,
            minHeight: 40,
            paddingHorizontal: 6,
            borderRadius: LUMO_RADIUS.pill,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            backgroundColor: pressed ? colors.accent : colors.accentSoft,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <AppText variant="label" color={colors.accentInk}>
            {initialsFromName(user?.full_name)}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
