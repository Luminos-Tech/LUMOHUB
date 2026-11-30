import React from "react";
import { TextInput, type TextInputProps, View } from "react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";

interface AppTextInputProps extends TextInputProps {
  label?: string;
  numeric?: boolean;
  flex?: number;
}

export function AppTextInput({
  label,
  numeric = false,
  flex,
  style,
  multiline,
  ...rest
}: AppTextInputProps) {
  return (
    <View style={{ gap: 4, flex }}>
      {label ? <AppText variant="caption">{label}</AppText> : null}
      <TextInput
        {...rest}
        multiline={multiline}
        placeholderTextColor={LUMO_COLORS.textMuted}
        style={[
          {
            minHeight: multiline ? 76 : 44,
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderColor: LUMO_COLORS.border,
            backgroundColor: LUMO_COLORS.surface,
            paddingHorizontal: 12,
            paddingVertical: multiline ? 10 : 8,
            fontSize: 15,
            fontFamily: numeric ? "Manrope_600SemiBold" : "BeVietnamPro_400Regular",
            fontVariant: numeric ? ["tabular-nums"] : undefined,
            color: LUMO_COLORS.text,
            textAlignVertical: multiline ? "top" : "center",
          },
          style,
        ]}
      />
    </View>
  );
}
