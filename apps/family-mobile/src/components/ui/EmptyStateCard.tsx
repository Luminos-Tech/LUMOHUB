import React, { type ReactNode } from "react";
import { View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface EmptyStateCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  ctaLabel?: string;
  onAction?: () => void;
}

export function EmptyStateCard({
  icon,
  title,
  description,
  ctaLabel,
  onAction,
}: EmptyStateCardProps) {
  const { colors } = useLumoTheme();

  return (
    <SurfaceCard style={{ alignItems: "center", gap: 12, paddingVertical: 28 }}>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: LUMO_RADIUS.pill,
          backgroundColor: colors.bgMuted,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </View>
      <AppText variant="h2" style={{ textAlign: "center" }}>{title}</AppText>
      <AppText variant="secondary" style={{ textAlign: "center", maxWidth: 320 }}>{description}</AppText>
      {ctaLabel && onAction ? (
        <View style={{ marginTop: 4, width: "100%" }}>
          <TouchButton fullWidth onPress={onAction}>{ctaLabel}</TouchButton>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
