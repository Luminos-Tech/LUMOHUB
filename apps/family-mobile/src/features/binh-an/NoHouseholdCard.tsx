import React, { useState } from "react";
import { TextInput, View } from "react-native";
import { Home, UserPlus } from "lucide-react-native";
import {
  HouseholdCreateSchema,
  JoinInviteRequestSchema,
  LUMO_COLORS,
  LUMO_RADIUS,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { ApiError, apiClient } from "@/lib/api-client";

interface NoHouseholdCardProps {
  onDone: () => Promise<void>;
}

export function NoHouseholdCard({ onDone }: NoHouseholdCardProps) {
  const [name, setName] = useState("Nhà Ba Mẹ");
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async () => {
    setErrorMsg(null);
    const parsed = HouseholdCreateSchema.safeParse({ name });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Tên hộ gia đình chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.createHousehold(parsed.data);
      await onDone();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa tạo được hộ gia đình.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    setErrorMsg(null);
    const parsed = JoinInviteRequestSchema.safeParse({ invite_code: inviteCode });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Mã mời gồm đúng 6 chữ số.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.joinHousehold(parsed.data);
      setInviteCode("");
      await onDone();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Mã mời không hợp lệ hoặc đã hết hạn."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <SurfaceCard style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Home size={20} color={LUMO_COLORS.accent} />
          <AppText variant="h2">Tạo ngôi nhà mới cho ba mẹ</AppText>
        </View>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Tên ngôi nhà (VD: Nhà Ba Mẹ)"
          placeholderTextColor={LUMO_COLORS.textMuted}
          style={{
            minHeight: 46,
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderColor: LUMO_COLORS.border,
            backgroundColor: LUMO_COLORS.surface,
            paddingHorizontal: 14,
            fontSize: 16,
            color: LUMO_COLORS.text,
          }}
        />
        <TouchButton size="lg" fullWidth loading={busy} onPress={() => void handleCreate()}>
          Tạo ngôi nhà đầu tiên
        </TouchButton>
      </SurfaceCard>

      <SurfaceCard style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <UserPlus size={20} color={LUMO_COLORS.accent} />
          <AppText variant="h2">Hoặc nhập mã mời 6 số từ anh chị em</AppText>
        </View>
        <TextInput
          value={inviteCode}
          onChangeText={(t) => setInviteCode(t.replace(/\D/g, ""))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="Nhập mã 6 số"
          placeholderTextColor={LUMO_COLORS.textMuted}
          style={{
            minHeight: 46,
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderColor: LUMO_COLORS.border,
            backgroundColor: LUMO_COLORS.surface,
            paddingHorizontal: 14,
            fontSize: 16,
            color: LUMO_COLORS.text,
          }}
        />
        <TouchButton variant="secondary" fullWidth disabled={busy} onPress={() => void handleJoin()}>
          Tham gia hộ gia đình
        </TouchButton>
      </SurfaceCard>

      {errorMsg ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: LUMO_COLORS.dangerSoft,
            padding: 12,
          }}
        >
          <AppText variant="label" color={LUMO_COLORS.danger}>
            {errorMsg}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
