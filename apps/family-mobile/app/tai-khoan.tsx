import React, { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, LogOut, Smartphone, Trash2 } from "lucide-react-native";
import { LUMO_COLORS, type SessionItem } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { PasswordCard } from "@/features/tai-khoan/PasswordCard";
import { ProfileCard } from "@/features/tai-khoan/ProfileCard";
import { apiClient } from "@/lib/api-client";
import { formatShortDate, formatTimeHHMM } from "@/lib/format";
import { useMobileSessionStore } from "@/store/mobile-session-store";

export default function TaiKhoanScreen() {
  const router = useRouter();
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
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <TouchButton
            variant="ghost"
            accessibilityLabel="Quay lại"
            icon={<ArrowLeft size={18} color={LUMO_COLORS.text} />}
            onPress={() => router.back()}
          >
            Quay lại
          </TouchButton>
          <AppText variant="h2">Tài khoản cá nhân</AppText>
          <View style={{ width: 64 }} />
        </View>

        <ProfileCard />
        <PasswordCard />

        <SurfaceCard style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Smartphone size={18} color={LUMO_COLORS.accent} />
            <AppText variant="h2">Thiết bị đang đăng nhập ({sessions.length})</AppText>
          </View>
          {sessionError ? (
            <AppText variant="caption" color={LUMO_COLORS.danger}>
              {sessionError}
            </AppText>
          ) : null}
          {sessions.length === 0 ? (
            <AppText variant="caption">Chưa có phiên nào khác.</AppText>
          ) : (
            sessions.map((s) => (
              <View
                key={s.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  paddingVertical: 6,
                  borderBottomWidth: 1,
                  borderBottomColor: LUMO_COLORS.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="label">
                    {s.device_name || `Thiết bị (${s.platform})`}
                  </AppText>
                  <AppText variant="caption">
                    {s.platform.toUpperCase()} · {formatShortDate(s.created_at)} {formatTimeHHMM(s.created_at)}
                  </AppText>
                </View>
                <TouchButton
                  variant="ghost"
                  disabled={busy}
                  accessibilityLabel={`Thu hồi phiên ${s.device_name || s.platform}`}
                  icon={<Trash2 size={16} color={LUMO_COLORS.danger} />}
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
          style={{ borderColor: LUMO_COLORS.danger, backgroundColor: LUMO_COLORS.dangerSoft }}
          icon={<LogOut size={18} color={LUMO_COLORS.danger} />}
          onPress={() => void signOut()}
        >
          <AppText variant="label" color={LUMO_COLORS.danger}>
            Đăng xuất khỏi thiết bị này
          </AppText>
        </TouchButton>
      </ScrollView>
    </SafeAreaView>
  );
}
