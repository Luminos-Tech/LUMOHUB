import React from "react";
import { Pressable, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";

export interface SettingsMenuItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badgeTone?: "safe" | "warn" | "danger" | "offline";
  badgeLabel?: string;
  onPress: () => void;
}

interface SettingsMenuGroupProps {
  title: string;
  items: SettingsMenuItem[];
}

export function SettingsMenuGroup({ title, items }: SettingsMenuGroupProps) {
  const { colors } = useLumoTheme();

  return (
    <View style={{ gap: 6 }}>
      <AppText variant="caption" style={{ paddingHorizontal: 4 }}>
        {title}
      </AppText>
      <SurfaceCard style={{ padding: 0, overflow: "hidden" }}>
        {items.map((item, idx) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={item.title}
            onPress={item.onPress}
            style={({ pressed }) => ({
              minHeight: 64,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
              borderTopWidth: idx > 0 ? 1 : 0,
              borderTopColor: colors.border,
            })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: LUMO_RADIUS.subcard,
                backgroundColor: colors.accentSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {item.icon}
            </View>

            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <AppText variant="label">{item.title}</AppText>
                {item.badgeLabel ? (
                  <StatusBadge tone={item.badgeTone ?? "offline"} label={item.badgeLabel} />
                ) : null}
              </View>
              <AppText variant="caption" numberOfLines={1}>
                {item.subtitle}
              </AppText>
            </View>

            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>
        ))}
      </SurfaceCard>
    </View>
  );
}
