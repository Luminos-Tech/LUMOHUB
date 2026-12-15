import React, { type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

interface SettingsSheetModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  contentPadding?: number;
  scrollable?: boolean;
}

export function SettingsSheetModal({
  visible,
  title,
  subtitle,
  onClose,
  children,
  contentPadding = 16,
  scrollable = true,
}: SettingsSheetModalProps) {
  const { colors, isDark } = useLumoTheme();
  const isIos = Platform.OS === "ios";

  const body = scrollable ? (
    <ScrollView
      style={{ flexGrow: 0, flexShrink: 1 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator
      contentContainerStyle={{
        padding: contentPadding,
        paddingBottom: 20,
        gap: 12,
      }}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ padding: contentPadding }}>{children}</View>
  );

  const innerContent = (
    <View style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Đóng ${title}`}
        onPress={onClose}
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: isDark ? colors.bg : colors.text,
            opacity: isDark ? 0.78 : 0.46,
          },
        ]}
      />
      <SafeAreaView
        edges={["top", "bottom"]}
        pointerEvents="box-none"
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: 14,
          paddingVertical: 18,
        }}
      >
        <KeyboardAvoidingView
          behavior={isIos ? "padding" : "height"}
          keyboardVerticalOffset={isIos ? 16 : 0}
          pointerEvents="box-none"
          style={{
            width: "100%",
            maxWidth: 460,
            maxHeight: "86%",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              width: "100%",
              maxHeight: "100%",
              backgroundColor: colors.surface,
              borderRadius: LUMO_RADIUS.card,
              borderWidth: 1,
              borderColor: isDark ? colors.borderStrong : colors.border,
              overflow: "hidden",
              shadowColor: colors.text,
              shadowOffset: { width: 0, height: 14 },
              shadowOpacity: isDark ? 0.55 : 0.22,
              shadowRadius: 28,
              elevation: 16,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                paddingHorizontal: 18,
                paddingVertical: 11,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <AppText variant="h2" numberOfLines={1} ellipsizeMode="tail">
                  {title}
                </AppText>
                {subtitle ? (
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Đóng ${title}`}
                hitSlop={8}
                onPress={onClose}
                style={({ pressed }) => ({
                  width: 36,
                  height: 36,
                  marginRight: -4,
                  borderRadius: LUMO_RADIUS.pill,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: pressed ? colors.bgMuted : "transparent",
                })}
              >
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {body}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {isIos ? innerContent : <SafeAreaProvider>{innerContent}</SafeAreaProvider>}
    </Modal>
  );
}
