import React from "react";
import { Image, Pressable, ScrollView, View } from "react-native";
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
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const setActiveHousehold = useFamilyStore((s) => s.setActiveHousehold);

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <View style={{ height: 2, backgroundColor: colors.accent }} />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          paddingHorizontal: 18,
          paddingVertical: 10,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Image
            source={require("../../../assets/images/logo-luminostech.png")}
            accessibilityLabel="Biểu tượng Luminos Tech"
            style={{ width: 32, height: 32, flexShrink: 0 }}
            resizeMode="contain"
          />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <AppText
              variant="h2"
              numberOfLines={1}
              ellipsizeMode="tail"
              style={{ flexShrink: 1, fontSize: 16.5, lineHeight: 22 }}
            >
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" numberOfLines={1} color={colors.textSecondary} style={{ flexShrink: 1 }}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isDark ? "Chuyển giao diện sáng Luminos" : "Chuyển giao diện tối Sapphire"}
            hitSlop={4}
            onPress={toggleTheme}
            style={{
              width: 40,
              height: 40,
              borderRadius: LUMO_RADIUS.pill,
              backgroundColor: colors.bgMuted,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isDark ? <Sun size={18} color={colors.warnInk} /> : <Moon size={18} color={colors.accentInk} />}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mở tài khoản cá nhân"
            hitSlop={4}
            onPress={() => router.push("/tai-khoan")}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: colors.accentSoft,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AppText variant="label" color={colors.accentInk}>
              {initialsFromName(user?.full_name)}
            </AppText>
          </Pressable>
        </View>
      </View>

      {households.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 10, gap: 8 }}
        >
          {households.map((hh) => {
            if (hh.id === undefined) return null;
            const selected = hh.id === activeHouseholdId;
            return (
              <Pressable
                key={hh.id}
                accessibilityRole="button"
                hitSlop={4}
                onPress={() => void setActiveHousehold(hh.id as number)}
                style={{
                  minHeight: 36,
                  paddingHorizontal: 12,
                  borderRadius: LUMO_RADIUS.pill,
                  borderWidth: 1,
                  borderColor: selected ? colors.accentInk : colors.border,
                  backgroundColor: selected ? colors.accentSoft : colors.surfaceElevated,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText
                  variant="caption"
                  numberOfLines={1}
                  color={selected ? colors.accentInk : colors.textSecondary}
                  style={selected ? { fontFamily: "BeVietnamPro_700Bold" } : undefined}
                >
                  {hh.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}
