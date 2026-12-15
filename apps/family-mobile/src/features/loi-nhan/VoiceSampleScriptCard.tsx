import React from "react";
import { Pressable, View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

interface VoiceSampleScriptCardProps {
  scripts: readonly string[];
  selectedIdx: number;
  onSelect: (idx: number) => void;
}

export function VoiceSampleScriptCard({
  scripts,
  selectedIdx,
  onSelect,
}: VoiceSampleScriptCardProps) {
  const { colors } = useLumoTheme();
  const activeScript = scripts[selectedIdx] ?? scripts[0] ?? "";

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <AppText variant="caption" color={colors.textMuted}>
          Gợi ý câu mẫu:
        </AppText>
        {scripts.length > 1 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {scripts.map((_, idx) => {
              const active = idx === selectedIdx;
              return (
                <Pressable
                  key={idx}
                  accessibilityRole="button"
                  hitSlop={4}
                  onPress={() => onSelect(idx)}
                  style={{
                    minHeight: 30,
                    paddingHorizontal: 10,
                    borderRadius: LUMO_RADIUS.pill,
                    backgroundColor: active ? colors.accentSoft : colors.bgMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary}>
                    {`Mẫu ${idx + 1}`}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
      <View style={{ borderLeftWidth: 2, borderLeftColor: colors.accentInk, paddingLeft: 10, paddingVertical: 2 }}>
        <AppText variant="secondary" color={colors.text} style={{ fontStyle: "italic" }}>
          &ldquo;{activeScript}&rdquo;
        </AppText>
      </View>
    </View>
  );
}
