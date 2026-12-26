import "../global.css";
import React, { useEffect, useRef, useState } from "react";
import { AppState, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  useFonts,
} from "@expo-google-fonts/be-vietnam-pro";
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
} from "@expo-google-fonts/manrope";
import { EmergencyTakeoverModal } from "@/components/emergency/EmergencyTakeoverModal";
import { ThemeProvider, useLumoTheme } from "@/context/ThemeContext";
import { setUnauthorizedHandler } from "@/lib/api-client";
import { mobileNetworkAdapter } from "@/lib/network-adapter";
import { extractIncidentNotificationData } from "@/lib/push-payload";
import { MobileFamilyWsClient } from "@/lib/ws-client";
import { familyStore, useFamilyStore } from "@/stores/family-store";
import { registerMobileSocketReconnect, registerMobileSocketStop, stopMobileSocket, useMobileSessionStore } from "@/stores/mobile-session-store";

import { getApiConfigError } from "@/lib/env";

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const router = useRouter();
  const { colors, isDark, themeReady } = useLumoTheme();

  const authStatus = useMobileSessionStore((s) => s.authStatus);
  const hydrateSession = useMobileSessionStore((s) => s.hydrateSession);
  const refreshPushRegistration = useMobileSessionStore((s) => s.refreshPushRegistration);
  const handleUnauthorized = useMobileSessionStore((s) => s.handleUnauthorized);
  const households = useFamilyStore((s) => s.households);
  const previousAppState = useRef(AppState.currentState);
  const wasBackgroundedRef = useRef(false);
  const previousHouseholds = useRef("");
  const configError = getApiConfigError();
  const [wsGeneration, setWsGeneration] = useState(0);
  const hhKey = households.map((h) => h.id ?? 0).sort((a, b) => a - b).join(",");

  const [fontsLoaded, fontError] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  useEffect(() => {
    if (themeReady && (fontsLoaded || fontError) && authStatus !== "hydrating") {
      void SplashScreen.hideAsync();
    }
  }, [themeReady, fontsLoaded, fontError, authStatus]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      handleUnauthorized();
    });
    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  useEffect(() => {
    familyStore.getState().setBrowserOnline(mobileNetworkAdapter.isOnline());
    return mobileNetworkAdapter.subscribe((online) => {
      familyStore.getState().setBrowserOnline(online);
    });
  }, []);


  useEffect(() => {
    if (authStatus !== "authenticated" || configError) return;
    let active = true;
    void refreshPushRegistration();

    const handleIncidentPush = (rawData: unknown, shouldNavigate: boolean) => {
      const incident = extractIncidentNotificationData(rawData);
      if (!incident) return;
      const state = familyStore.getState();
      if (state.loadingBootstrap) {
        void state.bootstrap(incident.household_id);
      } else if (state.activeHouseholdId !== incident.household_id) {
        void state.setActiveHousehold(incident.household_id);
      } else {
        void state.refreshOverview();
        void state.refreshIncidents();
      }
      if (shouldNavigate) {
        router.navigate("/(tabs)/binh-an");
      }
    };

    void (async () => {
      let coldHouseholdId: number | null = null;
      if (typeof Notifications.getLastNotificationResponseAsync === "function") {
        try {
          const res = await Promise.race([
            Notifications.getLastNotificationResponseAsync(),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 200)),
          ]);
          const incident = res ? extractIncidentNotificationData(res.notification.request.content.data) : null;
          if (incident) coldHouseholdId = incident.household_id;
        } catch {
          coldHouseholdId = null;
        }
      }
      if (!active) return;
      await familyStore.getState().bootstrap(coldHouseholdId);
      if (active && coldHouseholdId !== null) {
        router.navigate("/(tabs)/binh-an");
      }
    })();

    const unsubscribeNetwork = mobileNetworkAdapter.subscribe((online) => {
      if (online && !useMobileSessionStore.getState().signingOut) void refreshPushRegistration();
    });
    const subReceived = Notifications.addNotificationReceivedListener((notification) => {
      handleIncidentPush(notification.request.content.data, false);
    });
    const subResponse = Notifications.addNotificationResponseReceivedListener((response) => {
      handleIncidentPush(response.notification.request.content.data, true);
    });

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      const previous = previousAppState.current;
      previousAppState.current = nextState;
      if (nextState === "background") {
        wasBackgroundedRef.current = true;
        stopMobileSocket();
        return;
      }
      if (nextState === "active" && (previous === "background" || wasBackgroundedRef.current)) {
        wasBackgroundedRef.current = false;
        void familyStore.getState().refreshOverview();
        setWsGeneration((g) => g + 1);
      }
    });

    return () => {
      active = false;
      unsubscribeNetwork();
      subReceived.remove();
      subResponse.remove();
      appStateSub.remove();
    };
  }, [authStatus, configError, refreshPushRegistration, router]);

  useEffect(() => {
    const previous = previousHouseholds.current;
    previousHouseholds.current = hhKey;
    if (previous && hhKey && previous !== hhKey) setWsGeneration((value) => value + 1);
  }, [hhKey]);

  useEffect(() => {
    if (authStatus !== "authenticated" || configError) return;
    const wsClient = new MobileFamilyWsClient({
      onMessage: (event) => familyStore.getState().applyWsEvent(event),
      onStateChange: (wsState) => familyStore.getState().setWsState(wsState),
      onAuthFailure: () => { void handleUnauthorized(); },
    });
    const unregisterStop = registerMobileSocketStop(() => wsClient.stop());
    const unregisterReconnect = registerMobileSocketReconnect(() => wsClient.reconnectNow());
    wsClient.start();
    return () => {
      unregisterStop();
      unregisterReconnect();
      wsClient.stop();
    };
  }, [authStatus, configError, handleUnauthorized, wsGeneration]);

  if (!themeReady || (!fontsLoaded && !fontError) || authStatus === "hydrating") {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  if (configError) return <View style={{ flex: 1, padding: 24, justifyContent: "center", backgroundColor: colors.bg }}><Text accessibilityRole="alert" style={{ color: colors.text }}>{configError}</Text></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? "light" : "dark"} backgroundColor={colors.bg} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="tai-khoan" />
      </Stack>
      {authStatus === "authenticated" ? <EmergencyTakeoverModal /> : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
