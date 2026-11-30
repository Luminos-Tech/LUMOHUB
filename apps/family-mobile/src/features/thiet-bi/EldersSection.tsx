import React, { useState } from "react";
import { View } from "react-native";
import { Plus, Trash2 } from "lucide-react-native";
import { ElderCreateSchema, type ElderRead, LUMO_COLORS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { ApiError, apiClient } from "@/lib/api-client";

interface EldersSectionProps {
  householdId: number;
  elders: ElderRead[];
  busy: boolean;
  setBusy: (b: boolean) => void;
  onChanged: () => Promise<void>;
  onFeedback: (fb: { type: "ok" | "err"; msg: string } | null) => void;
}

export function EldersSection({
  householdId,
  elders,
  busy,
  setBusy,
  onChanged,
  onFeedback,
}: EldersSectionProps) {
  const [elderName, setElderName] = useState("");
  const [elderPhone, setElderPhone] = useState("");

  const handleAddElder = async () => {
    onFeedback(null);
    const parsed = ElderCreateSchema.safeParse({
      display_name: elderName,
      phone: elderPhone.trim() || null,
    });
    if (!parsed.success) {
      onFeedback({
        type: "err",
        msg: parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ.",
      });
      return;
    }
    setBusy(true);
    try {
      await apiClient.createElder(householdId, parsed.data);
      setElderName("");
      setElderPhone("");
      await onChanged();
      onFeedback({ type: "ok", msg: "Đã thêm hồ sơ ba mẹ." });
    } catch (err) {
      onFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới thêm được hồ sơ.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: LUMO_COLORS.border, paddingTop: 12, gap: 8 }}>
      <AppText variant="label">Số điện thoại ba mẹ (cho nút Gọi khẩn cấp)</AppText>
      {elders.map((el) => (
        <View
          key={el.id}
          style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
        >
          <AppText variant="body" style={{ flex: 1 }}>
            {el.display_name} ·{" "}
            <AppText variant="num" color={LUMO_COLORS.textSecondary}>
              {el.phone || "Chưa có SĐT"}
            </AppText>
          </AppText>
          <TouchButton
            variant="ghost"
            disabled={busy}
            accessibilityLabel={`Xóa hồ sơ ${el.display_name}`}
            icon={<Trash2 size={16} color={LUMO_COLORS.danger} />}
            onPress={() => {
              onFeedback(null);
              void apiClient
                .deleteElder(el.id)
                .then(onChanged)
                .catch((err) => {
                  onFeedback({
                    type: "err",
                    msg: err instanceof ApiError ? err.message : "Chưa xóa được hồ sơ này.",
                  });
                });
            }}
          >
            {null}
          </TouchButton>
        </View>
      ))}

      <View style={{ flexDirection: "row", gap: 8 }}>
        <AppTextInput
          flex={1}
          value={elderName}
          onChangeText={setElderName}
          placeholder="Tên (VD: Ba, Mẹ)"
        />
        <AppTextInput
          flex={1}
          numeric
          value={elderPhone}
          onChangeText={setElderPhone}
          keyboardType="phone-pad"
          placeholder="SĐT (090...)"
        />
      </View>
      <TouchButton
        variant="secondary"
        disabled={busy}
        icon={<Plus size={16} color={LUMO_COLORS.text} />}
        onPress={() => void handleAddElder()}
      >
        Thêm hồ sơ ba mẹ
      </TouchButton>
    </View>
  );
}
