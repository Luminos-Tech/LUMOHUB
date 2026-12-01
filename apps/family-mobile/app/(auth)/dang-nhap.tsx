import React, { useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Device from "expo-device";
import { HeartHandshake, Mic, Moon, ShieldCheck, Sun } from "lucide-react-native";
import { LoginRequestSchema, LUMO_RADIUS, RegisterRequestSchema } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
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

  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const mobilePlatform: "ios" | "android" = Platform.OS === "ios" ? "ios" : "android";
  const deviceLabel = (Device.modelName || Device.deviceName || `LUMO ${mobilePlatform}`).slice(0, 100);

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (mode === "register") {
      const parsed = RegisterRequestSchema.safeParse({
        full_name: fullName,
        email,
        password,
        platform: mobilePlatform,
        device_name: deviceLabel,
      });
      if (!parsed.success) {
        setErrorMsg(parsed.error.issues[0]?.message ?? "Vui lòng kiểm tra thông tin đăng ký.");
        return;
      }
      setLoading(true);
      try {
        await apiClient.register(parsed.data);
        markAuthenticated();
      } catch (err) {
        setErrorMsg(err instanceof ApiError ? err.message : "Chưa thể tạo tài khoản, vui lòng thử lại.");
      } finally {
        setLoading(false);
      }
      return;
    }

    const parsed = LoginRequestSchema.safeParse({
      email,
      password,
      platform: mobilePlatform,
      device_name: deviceLabel,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Vui lòng nhập email và mật khẩu.");
      return;
    }

    setLoading(true);
    try {
      await apiClient.login(parsed.data);
      markAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Đăng nhập chưa thành công, vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  const scrollBody = (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 16 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: LUMO_RADIUS.subcard,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              alignItems: "center",
              justifyContent: "center",
              padding: 6,
            }}
          >
            <Image
              source={require("../../assets/images/logo-luminostech.png")}
              accessibilityLabel="Logo Luminos Tech"
              style={{ width: 28, height: 28 }}
              resizeMode="contain"
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="label" numberOfLines={1}>Luminos Tech</AppText>
            <AppText variant="caption" numberOfLines={1}>Hệ sinh thái đồng hành LUMO</AppText>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isDark ? "Chuyển giao diện sáng Luminos" : "Chuyển giao diện tối Sapphire"}
          hitSlop={4}
          onPress={toggleTheme}
          style={{
            width: 44,
            height: 44,
            borderRadius: LUMO_RADIUS.pill,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {isDark ? <Sun size={18} color={colors.warnInk} /> : <Moon size={18} color={colors.accentInk} />}
        </Pressable>
      </View>

      <SurfaceCard ambient style={{ gap: 12 }}>
        <View
          style={{
            alignSelf: "flex-start",
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: colors.accentSoft,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}
        >
          <AppText variant="caption" color={colors.accentInk} style={{ fontFamily: "BeVietnamPro_700Bold" }}>
            Nguyên mẫu đồng hành không camera
          </AppText>
        </View>

        <View style={{ gap: 4 }}>
          <AppText variant="hero">Mở ứng dụng là biết nhà ba mẹ bình an</AppText>
          <AppText variant="secondary">
            Tôn trọng sự riêng tư, giúp ba mẹ trò chuyện bằng giọng tiếng Việt và một nút bấm trên LUMO Hub.
          </AppText>
        </View>

        <View style={{ overflow: "hidden", borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.border }}>
          <Image
            source={require("../../assets/images/hub-on-shelf.webp")}
            accessibilityLabel="Thiết bị LUMO Hub đặt trên kệ gỗ gia đình"
            style={{ width: "100%", height: 146 }}
            resizeMode="cover"
          />
        </View>

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={16} color={colors.safeInk} />
            <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>Không dùng camera giám sát</AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <HeartHandshake size={16} color={colors.accentInk} />
            <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>Điểm danh 1 chạm mỗi ngày</AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Mic size={16} color={colors.warnInk} />
            <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>Gửi giọng con cháu về Hub</AppText>
          </View>
        </View>
      </SurfaceCard>

      <SurfaceCard style={{ gap: 14 }}>
        <View style={{ gap: 3 }}>
          <AppText variant="h1">LUMO Gia Đình</AppText>
          <AppText variant="secondary">
            Đăng nhập hoặc tạo tài khoản gia đình để kết nối với ngôi nhà của bạn.
          </AppText>
        </View>

        <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.subcard, padding: 4, gap: 4 }}>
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
                  paddingHorizontal: 8,
                }}
              >
                <AppText variant="label" numberOfLines={1} color={active ? colors.accentInk : colors.textSecondary}>
                  {tab === "login" ? "Đăng nhập" : "Tạo tài khoản"}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {mode === "register" ? (
          <AppTextInput
            label="Họ tên của bạn"
            value={fullName}
            onChangeText={setFullName}
            autoComplete="name"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => emailRef.current?.focus()}
            placeholder="Ví dụ: Anh Hai"
          />
        ) : null}

        <AppTextInput
          inputRef={emailRef}
          label="Địa chỉ email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => passwordRef.current?.focus()}
          placeholder="conchau@giadinh.vn"
        />

        <AppTextInput
          inputRef={passwordRef}
          label="Mật khẩu"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === "login" ? "password" : "password-new"}
          returnKeyType="done"
          onSubmitEditing={() => void handleSubmit()}
          placeholder="Nhập mật khẩu của bạn"
        />

        {errorMsg ? (
          <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
            <AppText variant="label" color={colors.dangerInk}>{errorMsg}</AppText>
          </View>
        ) : null}

        <TouchButton size="lg" fullWidth loading={loading} onPress={() => void handleSubmit()}>
          {mode === "login" ? "Vào trang gia đình" : "Tạo tài khoản gia đình"}
        </TouchButton>
      </SurfaceCard>

      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, paddingHorizontal: 4 }}>
        <ShieldCheck size={17} color={colors.safeInk} style={{ marginTop: 1 }} />
        <AppText variant="caption" style={{ flex: 1 }}>
          Phiên đăng nhập được mã hóa an toàn trong SecureStore trên thiết bị.
        </AppText>
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ height: 2, backgroundColor: colors.accent }} />
      {Platform.OS === "ios" ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {scrollBody}
        </KeyboardAvoidingView>
      ) : (
        scrollBody
      )}
    </SafeAreaView>
  );
}
