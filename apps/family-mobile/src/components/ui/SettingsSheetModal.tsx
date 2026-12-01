import React, { type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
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
  contentPadding = 18,
  scrollable = true,
}: SettingsSheetModalProps) {
  const { colors } = useLumoTheme();
  const isIos = Platform.OS === "ios";

  const body = scrollable ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: contentPadding,
        paddingBottom: 32,
        gap: 14,
      }}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1 }}>{children}</View>
  );

  const innerContent = (
    <SafeAreaView
      edges={isIos ? ["bottom"] : ["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.bg }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          paddingHorizontal: 18,
          paddingVertical: 12,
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
        <TouchButton
          variant="ghost"
          size="sm"
          style={{ flexShrink: 0 }}
          accessibilityLabel={`Đóng ${title}`}
          icon={<X size={19} color={colors.text} />}
          onPress={onClose}
        >
          Đóng
        </TouchButton>
      </View>

      {isIos ? (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={16}
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={isIos ? "pageSheet" : "fullScreen"}
      statusBarTranslucent={isIos ? undefined : false}
      onRequestClose={onClose}
    >
      {isIos ? innerContent : <SafeAreaProvider>{innerContent}</SafeAreaProvider>}
    </Modal>
  );
}
