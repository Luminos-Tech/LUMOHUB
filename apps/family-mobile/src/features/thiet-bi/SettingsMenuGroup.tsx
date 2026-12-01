import React from "react";
import { Pressable, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";

export interface SettingsMenuItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badgeTone?: BadgeTone;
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
            style={{
              minHeight: 64,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              backgroundColor: colors.surface,
              borderTopWidth: idx > 0 ? 1 : 0,
              borderTopColor: colors.border,
            }}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: LUMO_RADIUS.subcard,
                backgroundColor: colors.accentSoft,
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {item.icon}
            </View>

            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AppText variant="label" numberOfLines={2}>
                {item.title}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                {item.subtitle}
              </AppText>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 }}>
              {item.badgeLabel ? (
                <StatusBadge tone={item.badgeTone ?? "offline"} label={item.badgeLabel} />
              ) : null}
              <ChevronRight size={18} color={colors.textSecondary} />
            </View>
          </Pressable>
        ))}
      </SurfaceCard>
    </View>
  );
}