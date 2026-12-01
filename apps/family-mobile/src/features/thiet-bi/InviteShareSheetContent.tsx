import React, { useState } from "react";
import { Share, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { QrCode, Share2, UserPlus } from "lucide-react-native";
import { JoinInviteRequestSchema, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";

interface InviteShareSheetContentProps {
  householdId: number;
  onChanged: () => Promise<void>;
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
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleCreateInvite = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.createInvite(householdId);
      setInviteCode(res.invite_code);
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới tạo được mã mời.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    setFeedback(null);
    const parsed = JoinInviteRequestSchema.safeParse({
      invite_code: joinCode,
      relationship_label: relationshipLabel.trim() || null,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: "Mã mời gồm đúng 6 chữ số." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.joinHousehold(parsed.data);
      setJoinCode("");
      setRelationshipLabel("");
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã tham gia ngôi nhà mới." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Mã mời không hợp lệ hoặc đã hết hạn.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 10 }}>
        <AppText variant="label">Tạo mã mời 6 số / mã QR</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          Mã mời có hiệu lực 15 phút để anh chị em hoặc người thân cùng theo dõi ba mẹ.
        </AppText>

        <TouchButton
          variant="secondary"
          fullWidth
          disabled={busy}
          icon={<QrCode size={18} color={colors.accentInk} />}
          onPress={() => void handleCreateInvite()}
        >
          {inviteCode ? "Tạo mã mời mới" : "Tạo mã mời 6 số / QR"}
        </TouchButton>

        {inviteCode ? (
          <View
            style={{
              alignItems: "center",
              gap: 10,
              borderRadius: LUMO_RADIUS.subcard,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surfaceElevated,
              padding: 14,
            }}
          >
            <View style={{ padding: 10, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.qrBg }}>
              <QRCode value={inviteCode} size={144} color={colors.qrFg} backgroundColor={colors.qrBg} />
            </View>
            <AppText
              variant="hero"
              color={colors.accentInk}
              style={{ fontFamily: "Manrope_700Bold", letterSpacing: 6, fontVariant: ["tabular-nums"] }}
            >
              {inviteCode}
            </AppText>
            <TouchButton
              fullWidth
              icon={<Share2 size={16} color={colors.onAccent} />}
              onPress={() =>
                void Share.share({
                  message: `Mã mời tham gia gia đình trên LUMO Hub: ${inviteCode} (hiệu lực 15 phút)`,
                }).catch(() => {})
              }
            >
              Chia sẻ mã mời
            </TouchButton>
          </View>
        ) : null}
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14, gap: 10 }}>
        <AppText variant="label">Tham gia một ngôi nhà khác</AppText>
        <AppTextInput
          label="Mã mời 6 chữ số"
          numeric
          value={joinCode}
          onChangeText={(t) => setJoinCode(t.replace(/\D/g, ""))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="VD: 123456"
        />
        <AppTextInput
          label="Vai trò / quan hệ (không bắt buộc)"
          value={relationshipLabel}
          onChangeText={setRelationshipLabel}
          maxLength={60}
          placeholder="VD: Con gái, Con rể, Cháu nội"
        />
        <TouchButton
          variant="secondary"
          fullWidth
          loading={busy}
          icon={<UserPlus size={16} color={colors.text} />}
          onPress={() => void handleJoin()}
        >
          Tham gia ngôi nhà
        </TouchButton>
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
    </View>
  );
}