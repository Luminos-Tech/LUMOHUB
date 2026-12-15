import React, { useState } from "react";
import { Switch, View } from "react-native";
import { KeyRound } from "lucide-react-native";
import { LUMO_RADIUS, PasswordChangeRequestSchema } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";

export function PasswordCard({ embedded = false, onSaved }: { embedded?: boolean; onSaved?: () => void }) {
  const { colors } = useLumoTheme();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (newPassword !== confirmPassword) {
      setErrorMsg("Mật khẩu xác nhận chưa trùng khớp.");
      return;
    }
    const parsed = PasswordChangeRequestSchema.safeParse({
      current_password: currentPassword,
      new_password: newPassword,
      revoke_other_sessions: revokeOthers,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Mật khẩu mới chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.changePassword(parsed.data);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa thể đổi mật khẩu lúc này.");
    } finally {
      setBusy(false);
    }
  };

  const formContent = (
    <View style={{ gap: 12 }}>
      <AppTextInput
        label="Mật khẩu hiện tại"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        value={currentPassword}
        onChangeText={setCurrentPassword}
      />
      <AppTextInput
        label="Mật khẩu mới"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="Từ 8 ký tự"
        value={newPassword}
        onChangeText={setNewPassword}
      />
      <AppTextInput
        label="Xác nhận mật khẩu"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
      />

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: 10,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <AppText variant="secondary" style={{ flex: 1 }}>
          Đăng xuất thiết bị khác
        </AppText>
        <Switch
          value={revokeOthers}
          onValueChange={setRevokeOthers}
          trackColor={{ false: colors.borderStrong, true: colors.accent }}
          thumbColor={colors.onAccent}
        />
      </View>

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>
            {errorMsg}
          </AppText>
        </View>
      ) : null}

      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, alignItems: "flex-end" }}>
        <TouchButton size="sm" variant={embedded ? "primary" : "secondary"} loading={busy} onPress={() => void handleSubmit()}>
          Lưu
        </TouchButton>
      </View>
    </View>
  );

  if (embedded) return formContent;

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <KeyRound size={18} color={colors.accentInk} />
          <AppText variant="h2">Đổi mật khẩu</AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          Dùng mật khẩu tối thiểu 8 ký tự để bảo vệ tài khoản gia đình.
        </AppText>
      </View>

      {formContent}
    </SurfaceCard>
  );
}