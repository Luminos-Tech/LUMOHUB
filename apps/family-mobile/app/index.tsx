import React from "react";
import { Redirect } from "expo-router";
import { useMobileSessionStore } from "@/stores/mobile-session-store";

export default function IndexRedirect() {
  const authStatus = useMobileSessionStore((s) => s.authStatus);

  if (authStatus === "authenticated") {
    return <Redirect href="/(tabs)/binh-an" />;
  }
  return <Redirect href="/(auth)/dang-nhap" />;
}
