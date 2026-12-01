import React from "react";
import { Platform, TextInput, type TextInputProps, View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

interface AppTextInputProps extends TextInputProps {
  label?: string;
  numeric?: boolean;
  flex?: number;
  inputRef?: React.Ref<TextInput>;
}

export function AppTextInput({
  label,
  numeric = false,
  flex,
  inputRef,
  style,
  multiline,
  ...rest
}: AppTextInputProps) {
  const { colors, isDark } = useLumoTheme();

  return (
    <View style={{ gap: 5, flex, minWidth: 0 }}>
      {label ? (
        <AppText variant="caption" numberOfLines={2}>
          {label}
        </AppText>
      ) : null}
      <TextInput
        ref={inputRef}
        {...rest}
        multiline={multiline}
        placeholderTextColor={colors.textMuted}
        style={[
          {
            minHeight: multiline ? 80 : 44,
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: isDark ? "#0B1324" : colors.surface,
            paddingHorizontal: 12,
            paddingVertical: multiline ? 10 : 8,
            fontSize: 15,
            lineHeight: 20,
            fontFamily: numeric ? "Manrope_600SemiBold" : "BeVietnamPro_400Regular",
            fontVariant: numeric ? ["tabular-nums"] : undefined,
            color: colors.text,
            textAlignVertical: multiline ? "top" : "center",
            ...(Platform.OS === "android" ? { includeFontPadding: false } : null),
          },
          style,
        ]}
      />
    </View>
  );
}