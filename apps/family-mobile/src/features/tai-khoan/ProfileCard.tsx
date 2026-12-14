import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Save } from "lucide-react-native";
import { LUMO_RADIUS, ProfileUpdateSchema } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

export function ProfileCard({ embedded = false }: { embedded?: boolean }) {
  const { colors } = useLumoTheme();
  const user = useFamilyStore((s) => s.user);
  const setUser = useFamilyStore((s) => s.setUser);

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    setFullName(user?.full_name ?? "");
    setPhone(user?.phone ?? "");
  }, [user?.full_name, user?.phone]);

  const handleSave = async () => {
    setFeedback(null);
    const parsed = ProfileUpdateSchema.safeParse({
      full_name: fullName,
      phone: phone.trim() || null,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Thông tin hồ sơ chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      const updated = await apiClient.updateProfile(parsed.data);
      setUser(updated);
      setFeedback({ type: "ok", msg: "Đã cập nhật hồ sơ cá nhân." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa lưu được hồ sơ." });
    } finally {
      setBusy(false);
    }
  };

  const fields = (
    <View style={{ gap: 12 }}>
      <AppTextInput
        label="Họ và tên"
        value={fullName}
        onChangeText={setFullName}
        maxLength={120}
        placeholder="Nhập họ và tên"
      />
      <AppTextInput
        label="Số điện thoại liên hệ"
        numeric
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
        maxLength={20}
        placeholder="VD: 0901234567"
      />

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

      <TouchButton
        fullWidth
        loading={busy}
        icon={<Save size={16} color={colors.onAccent} />}
        onPress={() => void handleSave()}
      >
        Lưu hồ sơ cá nhân
      </TouchButton>
    </View>
  );

  if (embedded) return fields;

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="h2" numberOfLines={1}>
            {user?.full_name || "Người dùng LUMO"}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {user?.email || "--"}
          </AppText>
        </View>
        <StatusBadge
          tone="accent"
          label={user?.role === "admin" ? "Quản trị viên" : "Gia đình"}
        />
      </View>

      {fields}
    </SurfaceCard>
  );
}
