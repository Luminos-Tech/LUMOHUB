import React from "react";
import { View } from "react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <View
      accessibilityLabel="Đang tải dữ liệu"
      style={{
        backgroundColor: LUMO_COLORS.surface,
        borderColor: LUMO_COLORS.border,
        borderWidth: 1,
        borderRadius: LUMO_RADIUS.card,
        padding: 18,
        gap: 12,
      }}
    >
      <View
        style={{
          height: 20,
          width: "38%",
          borderRadius: LUMO_RADIUS.pill,
          backgroundColor: LUMO_COLORS.bgMuted,
        }}
      />
      <View
        style={{
          height: 26,
          width: "78%",
          borderRadius: LUMO_RADIUS.subcard,
          backgroundColor: LUMO_COLORS.bgMuted,
        }}
      />
      {Array.from({ length: Math.max(0, lines - 1) }).map((_, idx) => (
        <View
          key={idx}
          style={{
            height: 16,
            width: idx % 2 === 0 ? "92%" : "68%",
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: LUMO_COLORS.surfaceElevated,
          }}
        />
      ))}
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
