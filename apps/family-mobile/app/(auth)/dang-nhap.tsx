import React, { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Device from "expo-device";
import { Moon, ShieldCheck, Sun } from "lucide-react-native";
import { LoginRequestSchema, LUMO_RADIUS, RegisterRequestSchema } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { getApiOrigin } from "@/lib/env";
import { useMobileSessionStore } from "@/store/mobile-session-store";

export default function DangNhapScreen() {
  const { colors, isDark, toggleTheme } = useLumoTheme();
  const markAuthenticated = useMobileSessionStore((s) => s.markAuthenticated);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mobilePlatform: "ios" | "android" = Platform.OS === "ios" ? "ios" : "android";
  const deviceLabel = (Device.modelName || Device.deviceName || `LUMO ${mobilePlatform}`).slice(0, 100);

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (mode === "register") {
      const parsed = RegisterRequestSchema.safeParse({ full_name: fullName, email, password, platform: mobilePlatform, device_name: deviceLabel });
      if (!parsed.success) {
        setErrorMsg(parsed.error.issues[0]?.message ?? "Vui lòng kiểm tra thông tin đăng ký.");
        return;
      }
      setLoading(true);
      try {
        await apiClient.register(parsed.data);
        markAuthenticated();
      } catch (err) {
        setErrorMsg(err instanceof ApiError ? err.message : "Không đăng ký được tài khoản. Vui lòng thử lại.");
      } finally {
        setLoading(false);
      }
      return;
    }

    const parsed = LoginRequestSchema.safeParse({ email, password, platform: mobilePlatform, device_name: deviceLabel });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Vui lòng nhập email và mật khẩu.");
      return;
    }

    setLoading(true);
    try {
      await apiClient.login(parsed.data);
      markAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Đăng nhập không thành công. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 18, flexGrow: 1, justifyContent: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <View style={{ width: 56, height: 56, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", padding: 6 }}>
              <Image source={require("../../assets/images/logo-luminostech.png")} accessibilityLabel="Logo Luminos Tech" style={{ width: 42, height: 42 }} resizeMode="contain" />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chuyển giao diện sáng hoặc tối"
              onPress={toggleTheme}
              style={{ width: 40, height: 40, borderRadius: LUMO_RADIUS.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}
            >
              {isDark ? <Sun size={18} color={colors.warnInk} /> : <Moon size={18} color={colors.accentInk} />}
            </Pressable>
          </View>

          <View style={{ gap: 6 }}>
            <AppText variant="hero">LUMO Gia đình</AppText>
            <AppText variant="secondary">
              Mở ứng dụng là biết nhà ba mẹ bình an, gửi một câu hỏi thăm ấm áp về loa Hub.
            </AppText>
          </View>

          <SurfaceCard style={{ gap: 16 }}>
            <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.subcard, padding: 4 }}>
              {(["login", "register"] as const).map((tab) => {
                const active = mode === tab;
                return (
                  <Pressable
                    key={tab}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setMode(tab);
                      setErrorMsg(null);
                    }}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: LUMO_RADIUS.button,
                      backgroundColor: active ? colors.surface : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <AppText variant="label" color={active ? colors.accentInk : colors.textSecondary}>
                      {tab === "login" ? "Đăng nhập" : "Tạo tài khoản"}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {mode === "register" ? (
              <View style={{ gap: 6 }}>
                <AppText variant="label">Tên xưng hô với ba mẹ</AppText>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Ví dụ: Anh Hai, Con gái Út"
                  placeholderTextColor={colors.textMuted}
                  style={{ minHeight: 46, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text }}
                />
              </View>
            ) : null}

            <View style={{ gap: 6 }}>
              <AppText variant="label">Email gia đình</AppText>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                placeholder="conchau@example.com"
                placeholderTextColor={colors.textMuted}
                style={{ minHeight: 46, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <AppText variant="label">Mật khẩu</AppText>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="password"
                placeholder="Nhập mật khẩu"
                placeholderTextColor={colors.textMuted}
                style={{ minHeight: 46, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text }}
              />
            </View>

            {errorMsg ? (
              <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
                <AppText variant="label" color={colors.dangerInk}>{errorMsg}</AppText>
              </View>
            ) : null}

            <TouchButton size="lg" fullWidth loading={loading} onPress={() => void handleSubmit()}>
              {mode === "login" ? "Vào ngôi nhà LUMO" : "Đăng ký và bắt đầu"}
            </TouchButton>
          </SurfaceCard>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
            <ShieldCheck size={18} color={colors.safeInk} />
            <AppText variant="caption" style={{ flex: 1 }}>
              Phiên đăng nhập được mã hóa an toàn trong SecureStore của thiết bị. Máy chủ: {getApiOrigin()}
            </AppText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
