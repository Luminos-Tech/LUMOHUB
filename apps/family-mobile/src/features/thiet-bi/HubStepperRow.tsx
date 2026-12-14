import React from "react";
import { View } from "react-native";
import { Minus, Plus } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface HubStepperRowProps {
  icon: React.ReactNode;
  label: string;
  helper?: string;
  valueText: string;
  divided?: boolean;
  disableMinus?: boolean;
  disablePlus?: boolean;
  onMinus: () => void;
  onPlus: () => void;
}

export function HubStepperRow({
  icon,
  label,
  helper,
  valueText,
  divided = false,
  disableMinus,
  disablePlus,
  onMinus,
  onPlus,
}: HubStepperRowProps) {
  const { colors } = useLumoTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        paddingVertical: 10,
        borderTopWidth: divided ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
            {icon}
            <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</AppText>
          </View>
          <View style={{ backgroundColor: colors.surface, borderRadius: LUMO_RADIUS.pill, paddingHorizontal: 9, paddingVertical: 2 }}>
            <AppText variant="caption" color={colors.accentInk}>{valueText}</AppText>
          </View>
        </View>
        {helper ? <AppText variant="caption" color={colors.textMuted}>{helper}</AppText> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 6, flexShrink: 0 }}>
        <TouchButton
          variant="secondary"
          size="sm"
          disabled={disableMinus}
          accessibilityLabel={`Giảm ${label}`}
          icon={<Minus size={15} color={colors.text} />}
          onPress={onMinus}
        >
          {null}
        </TouchButton>
        <TouchButton
          variant="secondary"
          size="sm"
          disabled={disablePlus}
          accessibilityLabel={`Tăng ${label}`}
          icon={<Plus size={15} color={colors.text} />}
          onPress={onPlus}
        >
          {null}
        </TouchButton>
      </View>
    </View>
  );
}
