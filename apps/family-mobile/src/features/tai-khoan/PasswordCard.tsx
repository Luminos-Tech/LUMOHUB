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

export function PasswordCard({ embedded = false }: { embedded?: boolean }) {
  const { colors } = useLumoTheme();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleSubmit = async () => {
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ type: "err", msg: "Mật khẩu xác nhận chưa trùng khớp." });
      return;
    }
    const parsed = PasswordChangeRequestSchema.safeParse({
      current_password: currentPassword,
      new_password: newPassword,
      revoke_other_sessions: revokeOthers,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mật khẩu mới chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.changePassword(parsed.data);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "ok",
        msg:
          res.revoked_sessions > 0
            ? `Đã đổi mật khẩu và đăng xuất ${res.revoked_sessions} thiết bị khác.`
            : "Đã cập nhật mật khẩu mới.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa thể đổi mật khẩu lúc này.",
      });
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
          borderRadius: 16,
          backgroundColor: colors.surfaceElevated,
          paddingHorizontal: 12,
          paddingVertical: 8,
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

      {feedback ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft,
            padding: 10,
          }}
        >
          <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
            {feedback.msg}
          </AppText>
        </View>
      ) : null}

      <TouchButton variant={embedded ? "primary" : "secondary"} fullWidth loading={busy} onPress={() => void handleSubmit()}>
        Lưu
      </TouchButton>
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