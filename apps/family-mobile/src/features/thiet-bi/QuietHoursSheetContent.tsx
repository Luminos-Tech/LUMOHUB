import React, { useEffect, useState } from "react";
import { Platform, Switch, View } from "react-native";
import { HouseholdPatchSchema, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

interface QuietHoursSheetContentProps {
  householdId: number;
  onChanged: () => Promise<void>;
}

export function QuietHoursSheetContent({
  householdId,
  onChanged,
}: QuietHoursSheetContentProps) {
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

  const handleSave = async () => {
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
      setFeedback({
        type: "err",
        msg: "Giờ yên tĩnh (HH:MM) hoặc ngưỡng im lặng (4–24 giờ) chưa đúng định dạng.",
      });
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchHousehold(householdId, parsed.data);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã lưu quy tắc nhà, địa chỉ và liên hệ hỗ trợ." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới chỉnh được mục này.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          borderRadius: LUMO_RADIUS.subcard,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceElevated,
          padding: 12,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="label">Tạm tắt lời nhắc thường ban đêm</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Hub giảm nhắc sinh hoạt trong khung giờ ngủ nhưng vẫn giữ nguyên báo động khẩn cấp.
          </AppText>
        </View>
        <Switch
          value={quietEnabled}
          onValueChange={setQuietEnabled}
          trackColor={{ false: colors.borderStrong, true: colors.accent }}
          thumbColor={Platform.OS === "android" ? "#FFFFFF" : colors.onAccent}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <AppTextInput
          flex={1}
          label="Từ giờ (HH:MM)"
          numeric
          value={quietStart}
          onChangeText={setQuietStart}
          maxLength={5}
          placeholder="21:30"
        />
        <AppTextInput
          flex={1}
          label="Đến giờ (HH:MM)"
          numeric
          value={quietEnd}
          onChangeText={setQuietEnd}
          maxLength={5}
          placeholder="06:00"
        />
      </View>

      <AppTextInput
        label="Ngưỡng cảnh báo im lặng bất thường (4–24 giờ)"
        numeric
        value={silenceHours}
        onChangeText={(t) => setSilenceHours(t.replace(/\D/g, ""))}
        keyboardType="number-pad"
        maxLength={2}
        placeholder="12"
      />

      <AppTextInput
        label="Địa chỉ nhà ba mẹ"
        value={address}
        onChangeText={setAddress}
        maxLength={255}
        placeholder="VD: 123 Nguyễn Trãi, Q.1, TP.HCM"
      />

      <AppTextInput
        label="Tên hàng xóm hỗ trợ"
        value={neighborName}
        onChangeText={setNeighborName}
        maxLength={150}
        placeholder="VD: Cô Lan nhà kế bên"
      />

      <AppTextInput
        label="Số điện thoại hàng xóm"
        numeric
        value={neighborPhone}
        onChangeText={setNeighborPhone}
        keyboardType="phone-pad"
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

      <TouchButton size="lg" fullWidth loading={busy} onPress={() => void handleSave()}>
        Lưu quy tắc & liên hệ
      </TouchButton>
    </View>
  );
}