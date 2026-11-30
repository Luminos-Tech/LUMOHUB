import React from "react";
import { Tabs } from "expo-router";
import { CalendarClock, Cpu, Mic, ShieldCheck } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LUMO_COLORS } from "@lumohub/family-shared";

export default function FamilyTabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: LUMO_COLORS.accent,
        tabBarInactiveTintColor: LUMO_COLORS.textMuted,
        tabBarLabelStyle: {
          fontFamily: "BeVietnamPro_600SemiBold",
          fontSize: 12,
          marginBottom: 2,
        },
        tabBarStyle: {
          backgroundColor: LUMO_COLORS.surface,
          borderTopColor: LUMO_COLORS.border,
          borderTopWidth: 1,
          height: 58 + bottomPad,
          paddingTop: 6,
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
        name="lich-nhac"
        options={{
          title: "Lịch nhắc",
          tabBarIcon: ({ color, size }) => <CalendarClock size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="thiet-bi"
        options={{
          title: "Thiết bị",
          tabBarIcon: ({ color, size }) => <Cpu size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
