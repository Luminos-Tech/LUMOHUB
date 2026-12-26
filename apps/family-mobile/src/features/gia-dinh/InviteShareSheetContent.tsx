import React, { useState } from "react";
import { Share, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { QrCode, Share2, UserPlus } from "lucide-react-native";
import { formatInviteQrPayload, JoinInviteRequestSchema, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";

interface InviteShareSheetContentProps {
  householdId: number;
  onChanged: (preferredHouseholdId?: number) => Promise<void>;
}

export function InviteShareSheetContent({
  householdId,
  onChanged,
}: InviteShareSheetContentProps) {
  const { colors } = useLumoTheme();
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [relationshipLabel, setRelationshipLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateInvite = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.createInvite(householdId);
      setInviteCode(res.invite_code);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới tạo được mã mời.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    setErrorMsg(null);
    const parsed = JoinInviteRequestSchema.safeParse({
      invite_code: joinCode,
      relationship_label: relationshipLabel.trim() || null,
    });
    if (!parsed.success) {
      setErrorMsg("Mã mời gồm đúng 6 chữ số.");
      return;
    }
    setBusy(true);
    try {
      const joined = await apiClient.joinHousehold(parsed.data);
      setJoinCode("");
      setRelationshipLabel("");
      await onChanged(joined.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Mã mời không hợp lệ hoặc đã hết hạn.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="label">Mã mời gia đình</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              Hiệu lực 15 phút.
            </AppText>
          </View>
          <TouchButton
            size="sm"
            variant="primary"
            disabled={busy}
            icon={<QrCode size={16} color={colors.onAccent} />}
            onPress={() => void handleCreateInvite()}
          >
            {inviteCode ? "Tạo mới" : "Tạo mã"}
          </TouchButton>
        </View>

        {inviteCode ? (
          <View
            style={{
              alignItems: "center",
              gap: 10,
              borderRadius: LUMO_RADIUS.subcard,
              borderWidth: 1,
              borderColor: colors.border,
              padding: 14,
            }}
          >
            <View style={{ padding: 10, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.qrBg }}>
              <QRCode value={formatInviteQrPayload(inviteCode)} size={136} color={colors.qrFg} backgroundColor={colors.qrBg} />
            </View>
            <AppText
              variant="hero"
              color={colors.accentInk}
              style={{ fontFamily: "Manrope_700Bold", letterSpacing: 6, fontVariant: ["tabular-nums"] }}
            >
              {inviteCode}
            </AppText>
            <TouchButton
              size="sm"
              variant="secondary"
              icon={<Share2 size={15} color={colors.text} />}
              onPress={() =>
                void Share.share({
                  message: `Mã mời tham gia gia đình trên LUMO Hub: ${inviteCode} (hiệu lực 15 phút)`,
                }).catch(() => {})
              }
            >
              Chia sẻ
            </TouchButton>
          </View>
        ) : null}
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14, gap: 10 }}>
        <AppText variant="label">Tham gia nhà khác</AppText>
        <AppTextInput
          label="Mã 6 số"
          numeric
          value={joinCode}
          onChangeText={(t) => setJoinCode(t.replace(/\D/g, ""))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="VD: 123456"
        />
        <AppTextInput
          label="Quan hệ (tùy chọn)"
          value={relationshipLabel}
          onChangeText={setRelationshipLabel}
          maxLength={60}
          placeholder="VD: Con gái, Con rể"
        />
        <View style={{ alignItems: "flex-end" }}>
          <TouchButton
            size="sm"
            variant="secondary"
            loading={busy}
            icon={<UserPlus size={15} color={colors.text} />}
            onPress={() => void handleJoin()}
          >
            Tham gia
          </TouchButton>
        </View>
      </View>

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>
            {errorMsg}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}