import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, LogOut, Monitor, Moon, Smartphone, Sun, Trash2 } from "lucide-react-native";
import { LUMO_RADIUS, type SessionItem, type ThemeMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { THEME_SWATCH_PREVIEWS, useLumoTheme } from "@/context/ThemeContext";
import { PasswordCard } from "@/features/tai-khoan/PasswordCard";
import { ProfileCard } from "@/features/tai-khoan/ProfileCard";
import { apiClient } from "@/lib/api-client";
import { formatShortDate, formatTimeHHMM } from "@/lib/format";
import { useMobileSessionStore } from "@/store/mobile-session-store";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Sáng Luminos" },
  { value: "dark", label: "Tối Sapphire" },
  { value: "system", label: "Theo máy" },
];

export default function TaiKhoanScreen() {
  const router = useRouter();
  const { colors, mode, setMode } = useLumoTheme();
  const signOut = useMobileSessionStore((s) => s.signOut);

  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const loadSessions = async () => {
    try {
      setSessions(await apiClient.listSessions());
    } catch {
      // Optional refresh
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleRevoke = async (sessionId: number) => {
    setBusy(true);
    setSessionError(null);
    try {
      await apiClient.revokeSession(sessionId);
      await loadSessions();
    } catch {
      setSessionError("Chưa thu hồi được phiên đăng nhập này.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <TouchButton variant="ghost" accessibilityLabel="Quay lại" icon={<ArrowLeft size={18} color={colors.text} />} onPress={() => router.back()}>
            Quay lại
          </TouchButton>
          <AppText variant="h2">Tài khoản cá nhân</AppText>
          <View style={{ width: 64 }} />
        </View>

        <SurfaceCard style={{ gap: 10 }}>
          <AppText variant="h2">Giao diện hiển thị</AppText>
          <AppText variant="caption">Mặc định dùng tông xanh sáng Luminos; chuyển sang Tối Sapphire bất cứ lúc nào.</AppText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {THEME_OPTIONS.map((opt) => {
              const active = mode === opt.value;
              const Icon = opt.value === "light" ? Sun : opt.value === "dark" ? Moon : Monitor;
              const iconColor = opt.value === "light" ? colors.warnInk : opt.value === "dark" ? colors.accentInk : colors.textSecondary;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setMode(opt.value)}
                  style={{
                    flex: 1,
                    minHeight: 86,
                    borderRadius: LUMO_RADIUS.subcard,
                    borderWidth: active ? 2 : 0,
                    borderColor: active ? colors.accent : "transparent",
                    backgroundColor: active ? colors.accentSoft : colors.bgMuted,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    padding: 6,
                  }}
                >
                  <View style={{ flexDirection: "row", width: 44, height: 22, borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: colors.border }}>
                    <View style={{ flex: 1, backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].bg, alignItems: "center", justifyContent: "center" }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].accent }} />
                    </View>
                    <View style={{ flex: 1, backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].bg2, alignItems: "center", justifyContent: "center" }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: THEME_SWATCH_PREVIEWS[opt.value].accent2 }} />
                    </View>
                  </View>
                  <Icon size={14} color={iconColor} />
                  <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary} style={{ fontFamily: "BeVietnamPro_600SemiBold", textAlign: "center" }}>
                    {opt.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </SurfaceCard>

        <ProfileCard />
        <PasswordCard />

        <SurfaceCard style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Smartphone size={18} color={colors.accentInk} />
            <AppText variant="h2">Thiết bị đang đăng nhập ({sessions.length})</AppText>
          </View>
          {sessionError ? <AppText variant="caption" color={colors.dangerInk}>{sessionError}</AppText> : null}
          {sessions.length === 0 ? (
            <AppText variant="caption">Chưa có phiên nào khác.</AppText>
          ) : (
            sessions.map((s) => (
              <View
                key={s.id}
                style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="label">{s.device_name || `Thiết bị (${s.platform})`}</AppText>
                  <AppText variant="caption">
                    {s.platform.toUpperCase()} · {formatShortDate(s.created_at)} {formatTimeHHMM(s.created_at)}
                  </AppText>
                </View>
                <TouchButton
                  variant="ghost"
                  disabled={busy}
                  accessibilityLabel={`Thu hồi phiên ${s.device_name || s.platform}`}
                  icon={<Trash2 size={16} color={colors.dangerInk} />}
                  onPress={() => void handleRevoke(s.id)}
                >
                  {null}
                </TouchButton>
              </View>
            ))
          )}
        </SurfaceCard>

        <TouchButton
          variant="secondary"
          fullWidth
          style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}
          icon={<LogOut size={18} color={colors.dangerInk} />}
          onPress={() => void signOut()}
        >
          <AppText variant="label" color={colors.dangerInk}>Đăng xuất khỏi thiết bị này</AppText>
        </TouchButton>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
