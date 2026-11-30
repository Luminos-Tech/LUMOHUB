import React from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { CalendarClock, Mic, Plus, ShieldCheck, Users } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { useLumoTheme } from "@/context/ThemeContext";

export default function FamilyTabsLayout() {
  const insets = useSafeAreaInsets();
  const { colors } = useLumoTheme();
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentInk,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontFamily: "BeVietnamPro_600SemiBold",
          fontSize: 11,
          marginBottom: 2,
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 62 + bottomPad,
          paddingTop: 6,
          paddingBottom: bottomPad,
          overflow: "visible",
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
          tabBarIcon: ({ color, size }) => <ShieldCheck size={size} color={color} />,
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
                width: 44,
                height: 44,
                marginTop: -14,
                borderRadius: LUMO_RADIUS.pill,
                backgroundColor: focused ? colors.accentHover : colors.accent,
                borderWidth: 3,
                borderColor: colors.bg,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus size={22} color={colors.onAccent} strokeWidth={2.5} />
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
