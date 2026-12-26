import React, { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, useRouter } from "expo-router";
import { ArrowLeft, KeyRound, LogOut, Monitor, Moon, ShieldCheck, Sun, User } from "lucide-react-native";
import { LUMO_RADIUS, type ThemeMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { PasswordCard } from "@/features/tai-khoan/PasswordCard";
import { ProfileCard } from "@/features/tai-khoan/ProfileCard";
import { SessionsCard } from "@/features/tai-khoan/SessionsCard";
import { SettingsMenuGroup } from "@/components/ui/SettingsMenuGroup";
import { useHubHeroTone } from "@/hooks/useHubHeroTone";
import { useFamilyStore } from "@/stores/family-store";
import { useMobileSessionStore } from "@/stores/mobile-session-store";

type AccountSheet = "profile" | "password" | "sessions" | null;

const THEME_MODES: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
  { value: "system", label: "Tự động" },
];

const SHEET_META: Record<Exclude<AccountSheet, null>, { title: string }> = {
  profile: { title: "Thông tin cá nhân" },
  password: { title: "Đổi mật khẩu" },
  sessions: { title: "Thiết bị đăng nhập" },
};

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
  const signOut = useMobileSessionStore((s) => s.signOut);
  const heroTone = useHubHeroTone();

  const [activeSheet, setActiveSheet] = useState<AccountSheet>(null);
  const [sessionCount, setSessionCount] = useState<number | null>(null);

  if (authStatus !== "authenticated") return <Redirect href="/(auth)/dang-nhap" />;

  const roleLabel = user?.role === "admin" ? "Quản trị viên" : "Tài khoản gia đình";
  const profileSummary = user?.phone ? `${user.full_name} · ${user.phone}` : (user?.full_name || "Cập nhật họ tên, SĐT");
  const ThemeIcon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ height: 2, backgroundColor: colors.accent }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            hitSlop={8}
            onPress={() => router.back()}
            style={{ width: 38, height: 38, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center" }}
          >
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <AppText variant="h2" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            Tài khoản
          </AppText>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 18 }}>
        {loadingBootstrap && !user ? (
          <SkeletonList rows={3} />
        ) : errorMessage && !user ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : (
          <>
            <SurfaceCard heroDark ambientTone={heroTone} style={{ padding: 14 }}>
              <HeroWaveBg />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: colors.heroTray,
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <AppText variant="label" color={colors.heroText}>
                    {initialsFromName(user?.full_name)}
                  </AppText>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="h2" color={colors.heroText} numberOfLines={1}>
                    {user?.full_name || "Tài khoản cá nhân"}
                  </AppText>
                  <AppText variant="caption" color={colors.heroTextSecondary} numberOfLines={1}>
                    {user?.email || "--"} · {roleLabel}
                  </AppText>
                </View>
              </View>
            </SurfaceCard>

            <SettingsMenuGroup
              title="Cài đặt tài khoản"
              items={[
                {
                  key: "profile",
                  icon: <User size={18} color={colors.textSecondary} />,
                  title: "Thông tin cá nhân",
                  subtitle: profileSummary,
                  onPress: () => setActiveSheet("profile"),
                },
                {
                  key: "password",
                  icon: <KeyRound size={18} color={colors.textSecondary} />,
                  title: "Mật khẩu và bảo mật",
                  subtitle: "Đổi mật khẩu đăng nhập",
                  onPress: () => setActiveSheet("password"),
                },
                {
                  key: "sessions",
                  icon: <ShieldCheck size={18} color={colors.textSecondary} />,
                  title: "Thiết bị đăng nhập",
                  subtitle: sessionCount !== null ? `${sessionCount} phiên đang hoạt động` : "Quản lý thiết bị đã đăng nhập",
                  onPress: () => setActiveSheet("sessions"),
                },
              ]}
            />

            <View style={{ gap: 6 }}>
              <AppText variant="caption" color={colors.textMuted} style={{ paddingHorizontal: 4 }}>
                Hiển thị
              </AppText>
              <SurfaceCard
                style={{
                  paddingHorizontal: 15,
                  paddingVertical: 11,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ width: 24, alignItems: "center", justifyContent: "center" }}>
                    <ThemeIcon size={18} color={colors.textSecondary} />
                  </View>
                  <AppText variant="label">Giao diện</AppText>
                </View>

                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Chế độ hiển thị"
                  style={{
                    flexDirection: "row",
                    backgroundColor: colors.bgMuted,
                    borderRadius: LUMO_RADIUS.pill,
                    padding: 3,
                    gap: 2,
                  }}
                >
                  {THEME_MODES.map((opt) => {
                    const active = mode === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        hitSlop={6}
                        onPress={() => setMode(opt.value)}
                        style={{
                          minHeight: 38,
                          paddingHorizontal: 10,
                          borderRadius: LUMO_RADIUS.pill,
                          backgroundColor: active ? colors.surface : "transparent",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <AppText
                          variant="caption"
                          color={active ? colors.text : colors.textSecondary}
                          style={{ fontFamily: active ? "BeVietnamPro_700Bold" : "BeVietnamPro_500Medium" }}
                        >
                          {opt.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </SurfaceCard>
            </View>

            <SettingsMenuGroup
              items={[
                {
                  key: "logout",
                  icon: <LogOut size={18} color={colors.dangerInk} />,
                  title: "Đăng xuất",
                  danger: true,
                  trailing: null,
                  onPress: () => void signOut(),
                },
              ]}
            />
          </>
        )}
      </ScrollView>

      <SettingsSheetModal
        visible={activeSheet !== null}
        title={activeSheet ? SHEET_META[activeSheet].title : ""}
        onClose={() => setActiveSheet(null)}
      >
        {activeSheet === "profile" ? (
          <ProfileCard embedded onSaved={() => setActiveSheet(null)} />
        ) : activeSheet === "password" ? (
          <PasswordCard embedded onSaved={() => setActiveSheet(null)} />
        ) : activeSheet === "sessions" ? (
          <SessionsCard embedded onCountChange={setSessionCount} />
        ) : null}
      </SettingsSheetModal>
    </SafeAreaView>
  );
}
