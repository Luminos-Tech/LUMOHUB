import React, { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import { ElderCreateSchema, ElderPatchSchema, type ElderRead, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { mobilityGroupLabelVi } from "@/lib/format";

interface EldersSectionProps {
  householdId: number;
  elders: ElderRead[];
  busy: boolean;
  setBusy: (b: boolean) => void;
  hideTopBorder?: boolean;
  onChanged: () => Promise<void>;
  onFeedback: (fb: { type: "ok" | "err"; msg: string } | null) => void;
}

type MobilityGroup = "independent" | "rehab" | "assisted";

const MOBILITY_OPTIONS: { value: MobilityGroup; label: string }[] = [
  { value: "independent", label: "Đi lại vững" },
  { value: "rehab", label: "Đang phục hồi" },
  { value: "assisted", label: "Cần hỗ trợ" },
];

export function EldersSection({
  householdId,
  elders,
  busy,
  setBusy,
  hideTopBorder = false,
  onChanged,
  onFeedback,
}: EldersSectionProps) {
  const { colors } = useLumoTheme();
  const [elderName, setElderName] = useState("");
  const [elderPhone, setElderPhone] = useState("");
  const [mobility, setMobility] = useState<MobilityGroup>("independent");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editMobility, setEditMobility] = useState<MobilityGroup>("independent");

  const handleAddElder = async () => {
    onFeedback(null);
    const parsed = ElderCreateSchema.safeParse({
      display_name: elderName,
      phone: elderPhone.trim() || null,
      mobility_group: mobility,
    });
    if (!parsed.success) {
      onFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.createElder(householdId, parsed.data);
      setElderName("");
      setElderPhone("");
      setMobility("independent");
      await onChanged();
      onFeedback({ type: "ok", msg: "Đã thêm hồ sơ ba mẹ." });
    } catch (err) {
      onFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới thêm được hồ sơ." });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (elderId: number) => {
    onFeedback(null);
    const parsed = ElderPatchSchema.safeParse({
      display_name: editName.trim(),
      phone: editPhone.trim() || null,
      mobility_group: editMobility,
    });
    if (!parsed.success) {
      onFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchElder(elderId, parsed.data);
      setEditingId(null);
      await onChanged();
      onFeedback({ type: "ok", msg: "Đã cập nhật hồ sơ ba mẹ." });
    } catch (err) {
      onFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới sửa được hồ sơ." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={{
        borderTopWidth: hideTopBorder ? 0 : 1,
        borderTopColor: colors.border,
        paddingTop: hideTopBorder ? 0 : 12,
        gap: 10,
      }}
    >
      <AppText variant="label">Số điện thoại & mức vận động của ba mẹ</AppText>
      {elders.map((el, idx) => (
        <View
          key={el.id}
          style={{
            paddingVertical: 8,
            borderBottomWidth: idx < elders.length - 1 ? 1 : 0,
            borderBottomColor: colors.border,
            gap: 8,
          }}
        >
          {editingId === el.id ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <AppTextInput flex={1} value={editName} onChangeText={setEditName} placeholder="Tên gọi" />
                <AppTextInput flex={1} numeric value={editPhone} onChangeText={setEditPhone} keyboardType="phone-pad" placeholder="SĐT" />
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {MOBILITY_OPTIONS.map((opt) => {
                  const sel = editMobility === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      accessibilityRole="button"
                      onPress={() => setEditMobility(opt.value)}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        borderRadius: LUMO_RADIUS.button,
                        borderWidth: 1,
                        borderColor: sel ? colors.accent : colors.border,
                        backgroundColor: sel ? colors.accentSoft : colors.surface,
                        alignItems: "center",
                        justifyContent: "center",
                        paddingHorizontal: 6,
                        paddingVertical: 6,
                      }}
                    >
                      <AppText variant="caption" style={{ textAlign: "center" }} color={sel ? colors.accentInk : colors.textSecondary}>
                        {opt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchButton variant="ghost" style={{ flex: 1 }} onPress={() => setEditingId(null)}>Hủy</TouchButton>
                <TouchButton style={{ flex: 1 }} loading={busy} onPress={() => void handleSaveEdit(el.id)}>Lưu thay đổi</TouchButton>
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <AppText variant="body">
                  {el.display_name} ·{" "}
                  <AppText variant="num" color={colors.textSecondary}>{el.phone || "Chưa có SĐT"}</AppText>
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {mobilityGroupLabelVi(el.mobility_group ?? "independent")}
                </AppText>
              </View>
              <TouchButton
                variant="ghost"
                disabled={busy}
                accessibilityLabel={`Sửa hồ sơ ${el.display_name}`}
                icon={<Pencil size={16} color={colors.accentInk} />}
                onPress={() => {
                  setEditingId(el.id);
                  setEditName(el.display_name);
                  setEditPhone(el.phone ?? "");
                  setEditMobility(el.mobility_group ?? "independent");
                }}
              >
                {null}
              </TouchButton>
              <TouchButton
                variant="ghost"
                disabled={busy}
                accessibilityLabel={`Xóa hồ sơ ${el.display_name}`}
                icon={<Trash2 size={16} color={colors.dangerInk} />}
                onPress={() => {
                  Alert.alert("Xóa hồ sơ Ba Mẹ?", `Bạn có chắc muốn xóa hồ sơ "${el.display_name}" khỏi gia đình?`, [
                    { text: "Hủy", style: "cancel" },
                    {
                      text: "Xóa",
                      style: "destructive",
                      onPress: () => {
                        onFeedback(null);
                        setBusy(true);
                        void apiClient
                          .deleteElder(el.id)
                          .then(onChanged)
                          .catch((err) => onFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa xóa được hồ sơ này." }))
                          .finally(() => setBusy(false));
                      },
                    },
                  ]);
                }}
              >
                {null}
              </TouchButton>
            </View>
          )}
        </View>
      ))}

      <View style={{ flexDirection: "row", gap: 8 }}>
        <AppTextInput flex={1} value={elderName} onChangeText={setElderName} placeholder="Tên (VD: Ba, Mẹ)" />
        <AppTextInput flex={1} numeric value={elderPhone} onChangeText={setElderPhone} keyboardType="phone-pad" placeholder="SĐT (090...)" />
      </View>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {MOBILITY_OPTIONS.map((opt) => {
          const sel = mobility === opt.value;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="button"
              onPress={() => setMobility(opt.value)}
              style={{
                flex: 1,
                minHeight: 44,
                borderRadius: LUMO_RADIUS.button,
                borderWidth: 1,
                borderColor: sel ? colors.accent : colors.border,
                backgroundColor: sel ? colors.accentSoft : colors.surface,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 6,
                paddingVertical: 6,
              }}
            >
              <AppText variant="caption" style={{ textAlign: "center" }} color={sel ? colors.accentInk : colors.textSecondary}>
                {opt.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <TouchButton variant="secondary" disabled={busy} icon={<Plus size={16} color={colors.text} />} onPress={() => void handleAddElder()}>
        Thêm hồ sơ ba mẹ
      </TouchButton>
    </View>
  );
}