import { Redirect } from "expo-router";
import { useMobileSessionStore } from "@/stores/mobile-session-store";
import React from "react";
import { Platform, View } from "react-native";
import { Tabs } from "expo-router";
import { CalendarClock, HeartHandshake, Mic, Plus, Users } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLumoTheme } from "@/context/ThemeContext";

export default function FamilyTabsLayout() {
  const insets = useSafeAreaInsets();
  const { colors } = useLumoTheme();
  const bottomPad = Math.max(12, insets.bottom);

  const authStatus = useMobileSessionStore((state) => state.authStatus);
  if (authStatus === "hydrating") return null;
  if (authStatus === "unauthenticated") return <Redirect href="/(auth)/dang-nhap" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: "transparent" },
        tabBarActiveTintColor: colors.navDockFg,
        tabBarInactiveTintColor: colors.navDockMuted,
        tabBarLabelStyle: {
          fontFamily: "BeVietnamPro_600SemiBold",
          fontSize: 10.5,
          lineHeight: 14,
          marginTop: 1,
          marginBottom: 0,
          ...(Platform.OS === "android" ? { includeFontPadding: false } : null),
        },
        tabBarStyle: {
          position: "absolute",
          left: 14,
          right: 14,
          bottom: bottomPad,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.navDockBg,
          borderTopWidth: 0,
          paddingTop: 6,
          paddingBottom: 6,
          paddingHorizontal: 8,
          shadowColor: colors.heroSurface,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.32,
          shadowRadius: 18,
          elevation: 8,
        },
        tabBarItemStyle: {
          minHeight: 46,
          borderRadius: 24,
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
          title: "",
          tabBarAccessibilityLabel: "Quét mã ghép nối thiết bị",
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                width: 44,
                height: 44,
                marginTop: 4,
                borderRadius: 22,
                backgroundColor: focused ? colors.warmPop : colors.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus size={20} color={focused ? colors.warmPopInk : colors.onAccent} strokeWidth={2.6} />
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
