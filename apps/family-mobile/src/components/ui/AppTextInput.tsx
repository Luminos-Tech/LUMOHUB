import React from "react";
import { TextInput, type TextInputProps, View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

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
  const { colors } = useLumoTheme();

  return (
    <View style={{ gap: 4, flex }}>
      {label ? <AppText variant="caption">{label}</AppText> : null}
      <TextInput
        {...rest}
        multiline={multiline}
        placeholderTextColor={colors.textMuted}
        style={[
          {
            minHeight: multiline ? 76 : 44,
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            paddingHorizontal: 12,
            paddingVertical: multiline ? 10 : 8,
            fontSize: 15,
            fontFamily: numeric ? "Manrope_600SemiBold" : "BeVietnamPro_400Regular",
            fontVariant: numeric ? ["tabular-nums"] : undefined,
            color: colors.text,
            textAlignVertical: multiline ? "top" : "center",
          },
          style,
        ]}
      />
    </View>
  );
}
