import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, useRouter } from "expo-router";
import { ArrowLeft, Check, Home, LogOut, Monitor, Moon, Sun } from "lucide-react-native";
import { LUMO_RADIUS, type ThemeMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { THEME_SWATCH_PREVIEWS, useLumoTheme } from "@/context/ThemeContext";
import { PasswordCard } from "@/features/tai-khoan/PasswordCard";
import { ProfileCard } from "@/features/tai-khoan/ProfileCard";
import { SessionsCard } from "@/features/tai-khoan/SessionsCard";
import { useFamilyStore } from "@/store/family-store";
import { useMobileSessionStore } from "@/store/mobile-session-store";

const THEME_OPTIONS: { value: ThemeMode; label: string; desc: string }[] = [
  { value: "light", label: "Sáng Luminos", desc: "Sáng dịu mắt" },
  { value: "dark", label: "Tối Sapphire", desc: "Nền tối sâu" },
  { value: "system", label: "Theo thiết bị", desc: "Tự động" },
];

function initialsFromName(name: string | null | undefined): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "L";
  if (parts.length === 1) return (parts[0] ?? "").slice(0, 1).toUpperCase();
  return `${(parts[0] ?? "").slice(0, 1)}${(parts[parts.length - 1] ?? "").slice(0, 1)}`.toUpperCase();
}

export default function TaiKhoanScreen() {
  const router = useRouter();
  const { colors, mode, setMode } = useLumoTheme();
  const user = useFamilyStore((s) => s.user);
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const authStatus = useMobileSessionStore((s) => s.authStatus);
  const signingOut = useMobileSessionStore((s) => s.signingOut);
  const signOut = useMobileSessionStore((s) => s.signOut);

  const isIos = Platform.OS === "ios";

  const scrollBody = (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
    >
      {loadingBootstrap && !user ? (
        <SkeletonList rows={3} />
      ) : errorMessage && !user ? (
        <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
      ) : (
        <>
          <SurfaceCard ambient style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: colors.accentSoft,
                  borderWidth: 1,
                  borderColor: colors.borderStrong,
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <AppText variant="label" color={colors.accentInk}>
                  {initialsFromName(user?.full_name)}
                </AppText>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                  <AppText variant="h2" numberOfLines={1}>
                    {user?.full_name || "Người dùng LUMO"}
                  </AppText>
                  <StatusBadge
                    tone="accent"
                    label={user?.role === "admin" ? "Quản trị viên" : "Tài khoản gia đình"}
                  />
                </View>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {user?.email || "--"}
                </AppText>
              </View>
            </View>
            <TouchButton
              size="sm"
              variant="secondary"
              style={{ alignSelf: "flex-start" }}
              icon={<Home size={15} color={colors.text} />}
              onPress={() => router.replace("/(tabs)/binh-an")}
            >
              Về Bình An
            </TouchButton>
          </SurfaceCard>

          <SurfaceCard style={{ gap: 10 }}>
            <AppText variant="h2">Giao diện hiển thị</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              Mặc định dùng tông xanh sáng Luminos; chuyển sang Tối Sapphire bất cứ lúc nào.
            </AppText>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {THEME_OPTIONS.map((opt) => {
                const active = mode === opt.value;
                const Icon = opt.value === "light" ? Sun : opt.value === "dark" ? Moon : Monitor;
                const iconColor =
                  opt.value === "light" ? colors.warnInk : opt.value === "dark" ? colors.accentInk : colors.textSecondary;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setMode(opt.value)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 102,
                      borderRadius: LUMO_RADIUS.subcard,
                      borderWidth: 2,
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accentSoft : colors.surfaceElevated,
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 4,
                      paddingHorizontal: 6,
                      paddingVertical: 8,
                    }}
                  >
                    {active ? (
                      <View style={{ position: "absolute", top: 6, right: 6 }}>
                        <Check size={13} color={colors.accentInk} />
                      </View>
                    ) : null}
                    <View
                      style={{
                        flexDirection: "row",
                        width: 44,
                        height: 22,
                        borderRadius: 8,
                        overflow: "hidden",
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].bg,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].accent }} />
                      </View>
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].bg2,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].accent2 }} />
                      </View>
                    </View>
                    <Icon size={14} color={iconColor} />
                    <AppText
                      variant="caption"
                      color={active ? colors.accentInk : colors.text}
                      style={{ fontFamily: "BeVietnamPro_600SemiBold", textAlign: "center" }}
                      numberOfLines={2}
                    >
                      {opt.label}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted} style={{ textAlign: "center", fontSize: 11 }} numberOfLines={1}>
                      {opt.desc}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </SurfaceCard>

          <ProfileCard />
          <PasswordCard />
          <SessionsCard />

          <TouchButton
            variant="secondary"
            fullWidth
            style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}
            icon={<LogOut size={18} color={colors.dangerInk} />}
            loading={signingOut}
            onPress={() => void signOut()}
          >
            Đăng xuất khỏi thiết bị này
          </TouchButton>
        </>
      )}
    </ScrollView>
  );

  if (authStatus !== "authenticated") return <Redirect href="/(auth)/dang-nhap" />;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ height: 2, backgroundColor: colors.accent }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 8 }}>
          <TouchButton
            variant="ghost"
            size="sm"
            style={{ flexShrink: 0 }}
            accessibilityLabel="Quay lại"
            icon={<ArrowLeft size={18} color={colors.text} />}
            onPress={() => router.back()}
          >
            Quay lại
          </TouchButton>
          <AppText variant="h2" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            Tài khoản cá nhân
          </AppText>
        </View>
      </View>

      {isIos ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {scrollBody}
        </KeyboardAvoidingView>
      ) : (
        <View style={{ flex: 1 }}>{scrollBody}</View>
      )}
    </SafeAreaView>
  );
}