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
import { useFamilyStore } from "@/stores/family-store";

export function ProfileCard({ embedded = false, onSaved }: { embedded?: boolean; onSaved?: () => void }) {
  const { colors } = useLumoTheme();
  const user = useFamilyStore((s) => s.user);
  const setUser = useFamilyStore((s) => s.setUser);

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user?.full_name ?? "");
    setPhone(user?.phone ?? "");
  }, [user?.full_name, user?.phone]);

  const handleSave = async () => {
    setErrorMsg(null);
    const parsed = ProfileUpdateSchema.safeParse({
      full_name: fullName,
      phone: phone.trim() || null,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin hồ sơ chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      const updated = await apiClient.updateProfile(parsed.data);
      setUser(updated);
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa lưu được hồ sơ.");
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
        label="Số điện thoại"
        numeric
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
        maxLength={20}
        placeholder="VD: 0901234567"
      />

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>
            {errorMsg}
          </AppText>
        </View>
      ) : null}

      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, alignItems: "flex-end" }}>
        <TouchButton
          size="sm"
          loading={busy}
          icon={<Save size={15} color={colors.onAccent} />}
          onPress={() => void handleSave()}
        >
          Lưu
        </TouchButton>
      </View>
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
