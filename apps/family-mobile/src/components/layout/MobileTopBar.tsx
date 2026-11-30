import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { LUMO_COLORS, LUMO_RADIUS, LUMO_TOUCH_TARGETS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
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
  const user = useFamilyStore((s) => s.user);

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="h1">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mở tài khoản cá nhân"
        onPress={() => router.push("/tai-khoan")}
        style={({ pressed }) => ({
          minWidth: LUMO_TOUCH_TARGETS.min,
          minHeight: LUMO_TOUCH_TARGETS.min,
          paddingHorizontal: 6,
          borderRadius: LUMO_RADIUS.pill,
          borderWidth: 1,
          borderColor: LUMO_COLORS.borderStrong,
          backgroundColor: pressed ? LUMO_COLORS.accent : LUMO_COLORS.accentSoft,
          alignItems: "center",
          justifyContent: "center",
        })}
      >
        <AppText variant="label" color={LUMO_COLORS.accent}>
          {initialsFromName(user?.full_name)}
        </AppText>
      </Pressable>
    </View>
  );
}
