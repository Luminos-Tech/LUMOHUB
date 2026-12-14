import React, { useEffect, useState } from "react";
import { Switch, View } from "react-native";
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
    <View style={{ gap: 12 }}>
      <View
        style={{
          borderRadius: 16,
          backgroundColor: colors.surfaceElevated,
          padding: 12,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="label">Giờ yên tĩnh</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              Tắt nhắc thường ban đêm, giữ cảnh báo khẩn.
            </AppText>
          </View>
          <Switch
            value={quietEnabled}
            onValueChange={setQuietEnabled}
            trackColor={{ false: colors.borderStrong, true: colors.accent }}
            thumbColor={colors.onAccent}
          />
        </View>

        <View
          style={{
            flexDirection: "row",
            gap: 10,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            opacity: quietEnabled ? 1 : 0.45,
          }}
        >
          <AppTextInput
            flex={1}
            label="Bắt đầu"
            numeric
            editable={quietEnabled}
            value={quietStart}
            onChangeText={setQuietStart}
            maxLength={5}
            placeholder="21:30"
            style={{ borderRadius: 12 }}
          />
          <AppTextInput
            flex={1}
            label="Kết thúc"
            numeric
            editable={quietEnabled}
            value={quietEnd}
            onChangeText={setQuietEnd}
            maxLength={5}
            placeholder="06:00"
            style={{ borderRadius: 12 }}
          />
        </View>
      </View>

      <View
        style={{
          borderRadius: 16,
          backgroundColor: colors.surfaceElevated,
          paddingHorizontal: 12,
          paddingVertical: 10,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="label">Ngưỡng im lặng</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Báo khi không tương tác (4 - 24 giờ)
          </AppText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <AppTextInput
            numeric
            value={silenceHours}
            onChangeText={(t) => setSilenceHours(t.replace(/\D/g, ""))}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="12"
            style={{ width: 58, minHeight: 38, textAlign: "center", borderRadius: 12 }}
          />
          <AppText variant="caption" color={colors.textSecondary}>giờ</AppText>
        </View>
      </View>

      <View
        style={{
          borderRadius: 16,
          backgroundColor: colors.surfaceElevated,
          padding: 12,
          gap: 10,
        }}
      >
        <AppTextInput
          label="Địa chỉ nhà"
          value={address}
          onChangeText={setAddress}
          maxLength={255}
          placeholder="Số nhà, đường, phường/xã..."
          style={{ borderRadius: 12 }}
        />

        <View style={{ flexDirection: "row", gap: 10 }}>
          <AppTextInput
            flex={1}
            label="Hàng xóm tin cậy"
            value={neighborName}
            onChangeText={setNeighborName}
            maxLength={150}
            placeholder="VD: Cô Lan"
            style={{ borderRadius: 12 }}
          />

          <AppTextInput
            flex={1}
            label="SĐT hàng xóm"
            numeric
            value={neighborPhone}
            onChangeText={setNeighborPhone}
            keyboardType="phone-pad"
            maxLength={20}
            placeholder="090..."
            style={{ borderRadius: 12 }}
          />
        </View>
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

      <TouchButton size="lg" fullWidth loading={busy} onPress={() => void handleSave()}>
        Lưu
      </TouchButton>
    </View>
  );
}