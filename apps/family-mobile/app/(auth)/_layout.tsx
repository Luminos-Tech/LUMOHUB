import { Redirect, Stack } from "expo-router";
import { useMobileSessionStore } from "@/stores/mobile-session-store";

export default function AuthLayout() {
  const authStatus = useMobileSessionStore((state) => state.authStatus);
  if (authStatus === "hydrating") return null;
  if (authStatus === "authenticated") return <Redirect href="/(tabs)/binh-an" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
