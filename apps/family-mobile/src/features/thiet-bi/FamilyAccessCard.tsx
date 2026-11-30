import React, { useEffect, useState } from "react";
import { Share, Switch, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { QrCode, Share2, UserPlus } from "lucide-react-native";
import { HouseholdPatchSchema, JoinInviteRequestSchema, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

interface FamilyAccessCardProps {
  householdId: number;
  onChanged: () => Promise<void>;
}

export function FamilyAccessCard({ householdId, onChanged }: FamilyAccessCardProps) {
  const { colors } = useLumoTheme();
  const households = useFamilyStore((s) => s.households);
  const currentHh = households.find((h) => h.id === householdId);

  const [quietEnabled, setQuietEnabled] = useState(currentHh?.quiet_hours_enabled ?? true);
  const [quietStart, setQuietStart] = useState(currentHh?.quiet_start_time ?? "21:30");
  const [quietEnd, setQuietEnd] = useState(currentHh?.quiet_end_time ?? "06:00");
  const [silenceHours, setSilenceHours] = useState(String(currentHh?.silence_threshold_hours ?? 12));
  const [address, setAddress] = useState(currentHh?.address ?? "");
  const [neighborName, setNeighborName] = useState(currentHh?.neighbor_name ?? "");
  const [neighborPhone, setNeighborPhone] = useState(currentHh?.neighbor_phone ?? "");

  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!currentHh) return;
    if (typeof currentHh.quiet_hours_enabled === "boolean") setQuietEnabled(currentHh.quiet_hours_enabled);
    if (currentHh.quiet_start_time) setQuietStart(currentHh.quiet_start_time);
    if (currentHh.quiet_end_time) setQuietEnd(currentHh.quiet_end_time);
    if (typeof currentHh.silence_threshold_hours === "number") setSilenceHours(String(currentHh.silence_threshold_hours));
    setAddress(currentHh.address ?? "");
    setNeighborName(currentHh.neighbor_name ?? "");
    setNeighborPhone(currentHh.neighbor_phone ?? "");
  }, [currentHh]);

  const handleSaveQuietHours = async () => {
    setFeedback(null);
    const parsed = HouseholdPatchSchema.safeParse({
      quiet_hours_enabled: quietEnabled,
      quiet_start_time: quietStart.trim(),
      quiet_end_time: quietEnd.trim(),
      silence_threshold_hours: Number(silenceHours),
      address: address.trim() || null,
      neighbor_name: neighborName.trim() || null,
      neighbor_phone: neighborPhone.trim() || null,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: "Giờ yên tĩnh (HH:MM) hoặc ngưỡng im lặng (4-24 giờ) chưa đúng." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchHousehold(householdId, parsed.data);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã lưu quy tắc nhà, địa chỉ và liên hệ hỗ trợ." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới chỉnh được mục này." });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvite = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.createInvite(householdId);
      setInviteCode(res.invite_code);
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới tạo được mã mời." });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    setFeedback(null);
    const parsed = JoinInviteRequestSchema.safeParse({ invite_code: joinCode });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: "Mã mời gồm đúng 6 chữ số." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.joinHousehold(parsed.data);
      setJoinCode("");
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã tham gia ngôi nhà mới." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Mã mời không hợp lệ hoặc đã hết hạn." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="h2">Giờ yên tĩnh & Cảnh báo im lặng</AppText>
          <AppText variant="secondary">Tạm tắt lời nhắc ban đêm trên Hub (vẫn giữ báo động khẩn cấp).</AppText>
        </View>
        <Switch value={quietEnabled} onValueChange={setQuietEnabled} trackColor={{ false: colors.borderStrong, true: colors.accent }} thumbColor={colors.onAccent} />
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <AppTextInput flex={1} label="Từ giờ" numeric value={quietStart} onChangeText={setQuietStart} maxLength={5} placeholder="21:30" />
        <AppTextInput flex={1} label="Đến giờ" numeric value={quietEnd} onChangeText={setQuietEnd} maxLength={5} placeholder="06:00" />
        <AppTextInput flex={1} label="Im lặng (4-24h)" numeric value={silenceHours} onChangeText={(t) => setSilenceHours(t.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={2} />
      </View>

      <AppTextInput label="Địa chỉ nhà ba mẹ" value={address} onChangeText={setAddress} maxLength={255} placeholder="VD: 123 Nguyễn Trãi, Q.1, TP.HCM" />

      <View style={{ flexDirection: "row", gap: 8 }}>
        <AppTextInput flex={1} value={neighborName} onChangeText={setNeighborName} placeholder="Tên hàng xóm hỗ trợ" />
        <AppTextInput flex={1} numeric value={neighborPhone} onChangeText={setNeighborPhone} keyboardType="phone-pad" placeholder="SĐT hàng xóm" />
      </View>

      <TouchButton fullWidth loading={busy} onPress={() => void handleSaveQuietHours()}>Lưu cấu hình ngôi nhà</TouchButton>

      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
        <AppText variant="h2">Mời anh chị em vào cùng ngôi nhà</AppText>
        <AppText variant="secondary">Mã mời 6 số và mã QR có hiệu lực trong 15 phút.</AppText>
        <TouchButton variant="secondary" fullWidth disabled={busy} icon={<QrCode size={18} color={colors.accentInk} />} onPress={() => void handleCreateInvite()}>
          Tạo mã mời 6 số / QR
        </TouchButton>

        {inviteCode ? (
          <SurfaceCard elevated style={{ alignItems: "center", gap: 10 }}>
            <View style={{ padding: 10, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.qrBg }}>
              <QRCode value={inviteCode} size={140} color={colors.qrFg} backgroundColor={colors.qrBg} />
            </View>
            <AppText variant="hero" color={colors.accentInk} style={{ fontFamily: "Manrope_700Bold", letterSpacing: 6 }}>{inviteCode}</AppText>
            <TouchButton variant="secondary" fullWidth icon={<Share2 size={16} color={colors.text} />} onPress={() => void Share.share({ message: `Mã mời LUMO Gia đình: ${inviteCode}` }).catch(() => {})}>
              Chia sẻ mã mời
            </TouchButton>
          </SurfaceCard>
        ) : null}

        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <AppTextInput flex={1} numeric value={joinCode} onChangeText={(t) => setJoinCode(t.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={6} placeholder="Nhập mã 6 số để vào nhà khác" />
          <TouchButton variant="secondary" disabled={busy} icon={<UserPlus size={16} color={colors.text} />} onPress={() => void handleJoin()}>Vào nhà</TouchButton>
        </View>
      </View>

      {feedback ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{feedback.msg}</AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
