import { Redirect } from "expo-router";
import { useMobileSessionStore } from "@/store/mobile-session-store";
import React from "react";
import { Platform, View } from "react-native";
import { Tabs } from "expo-router";
import { CalendarClock, HeartHandshake, Mic, Plus, Users } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLumoTheme } from "@/context/ThemeContext";

export default function FamilyTabsLayout() {
  const insets = useSafeAreaInsets();
  const { colors } = useLumoTheme();
  const bottomPad = Math.max(8, insets.bottom);

  const authStatus = useMobileSessionStore((state) => state.authStatus);
  if (authStatus === "hydrating") return null;
  if (authStatus === "unauthenticated") return <Redirect href="/(auth)/dang-nhap" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentInk,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontFamily: "BeVietnamPro_600SemiBold",
          fontSize: 11,
          lineHeight: 15,
          marginTop: 2,
          marginBottom: 2,
          ...(Platform.OS === "android" ? { includeFontPadding: false } : null),
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 68 + bottomPad,
          paddingTop: 7,
          paddingBottom: bottomPad,
        },
        tabBarItemStyle: {
          minHeight: 46,
        },
      }}
    >
      <Tabs.Screen
        name="binh-an"
        options={{
          title: "Bình An",
          tabBarIcon: ({ color, size }) => <HeartHandshake size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="loi-nhan"
        options={{
          title: "Lời nhắn",
          tabBarIcon: ({ color, size }) => <Mic size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="quet-ma"
        options={{
          title: "Quét mã",
          tabBarAccessibilityLabel: "Quét mã ghép nối thiết bị",
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                width: 34,
                height: 34,
                marginTop: -4,
                borderRadius: 17,
                backgroundColor: focused ? colors.accentHover : colors.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus size={18} color={colors.onAccent} strokeWidth={2.5} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="lich-nhac"
        options={{
          title: "Lịch nhắc",
          tabBarIcon: ({ color, size }) => <CalendarClock size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="gia-dinh"
        options={{
          title: "Gia đình",
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
