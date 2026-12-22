import { Link } from "expo-router";
import { View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { useMobileSessionStore } from "@/stores/mobile-session-store";

export default function NotFound() {
  const { colors } = useLumoTheme();
  const authenticated = useMobileSessionStore((state) => state.authStatus === "authenticated");
  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 16, backgroundColor: colors.bg }}>
      <AppText variant="h2">Không tìm thấy trang này</AppText>
      <Link href={authenticated ? "/(tabs)/binh-an" : "/(auth)/dang-nhap"}>Về trang chính</Link>
    </View>
  );
}
