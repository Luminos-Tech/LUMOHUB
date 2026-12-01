import React from "react";
import { View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { useLumoTheme } from "@/context/ThemeContext";

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  const { colors } = useLumoTheme();

  return (
    <View
      accessibilityLabel="Đang tải dữ liệu"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: LUMO_RADIUS.card,
        padding: 18,
        gap: 12,
      }}
    >
      <View style={{ height: 20, width: "38%", borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted }} />
      <View style={{ height: 26, width: "78%", borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted }} />
      {Array.from({ length: Math.max(0, lines - 1) }).map((_, idx) => (
        <View
          key={idx}
          style={{
            height: 16,
            width: idx % 2 === 0 ? "92%" : "68%",
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: colors.bgMuted,
          }}
        />
      ))}
    </View>
  );
}

export function SkeletonHero() {
  const { colors } = useLumoTheme();

  return (
    <View accessibilityLabel="Đang tải dữ liệu gia đình" style={{ gap: 14 }}>
      <View
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: LUMO_RADIUS.card,
          padding: 18,
          gap: 14,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <View style={{ height: 26, width: 136, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted }} />
          <View style={{ height: 18, width: 88, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted }} />
        </View>
        <View style={{ height: 28, width: "80%", borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted }} />
        <View style={{ height: 18, width: "58%", borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 4 }}>
          {Array.from({ length: 3 }).map((_, idx) => (
            <View key={idx} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <View style={{ width: 68, height: 68, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.bgMuted }} />
              <View style={{ height: 14, width: 52, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted }} />
            </View>
          ))}
        </View>
        <View style={{ height: 48, borderRadius: LUMO_RADIUS.button, backgroundColor: colors.bgMuted }} />
        <View style={{ flexDirection: "row", gap: 6 }}>
          {Array.from({ length: 7 }).map((_, idx) => (
            <View key={idx} style={{ flex: 1, height: 46, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted }} />
          ))}
        </View>
      </View>
      <SkeletonCard lines={2} />
    </View>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <View style={{ gap: 14 }}>
      {Array.from({ length: rows }).map((_, idx) => (
        <SkeletonCard key={idx} lines={idx === 0 ? 3 : 2} />
      ))}
    </View>
  );
}
