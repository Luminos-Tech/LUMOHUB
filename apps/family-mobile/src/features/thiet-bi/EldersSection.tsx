import React, { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import {
  ElderCreateSchema,
  ElderPatchSchema,
  formatBirthDateVi,
  type ElderRead,
  LUMO_RADIUS,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import {
  buildBirthDateIso,
  type BirthDateParts,
  ElderBirthDateInputs,
  splitBirthDateParts,
} from "@/features/thiet-bi/ElderBirthDateInputs";
import { ApiError, apiClient } from "@/lib/api-client";
import { mobilityGroupLabelVi } from "@/lib/format";

interface EldersSectionProps {
  householdId: number;
  elders: ElderRead[];
  busy: boolean;
  setBusy: (b: boolean) => void;
  hideTopBorder?: boolean;
  onChanged: () => Promise<void>;
  onError: (msg: string | null) => void;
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
  onError,
}: EldersSectionProps) {
  const { colors } = useLumoTheme();
  const [elderName, setElderName] = useState("");
  const [elderPhone, setElderPhone] = useState("");
  const [elderBirthParts, setElderBirthParts] = useState<BirthDateParts>({ day: "", month: "", year: "" });
  const [mobility, setMobility] = useState<MobilityGroup>("independent");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editBirthParts, setEditBirthParts] = useState<BirthDateParts>({ day: "", month: "", year: "" });
  const [editMobility, setEditMobility] = useState<MobilityGroup>("independent");

  const handleAddElder = async () => {
    onError(null);
    const bdate = buildBirthDateIso(elderBirthParts);
    if (bdate.error) {
      onError(bdate.error);
      return;
    }
    const parsed = ElderCreateSchema.safeParse({
      display_name: elderName,
      phone: elderPhone.trim() || null,
      birth_date: bdate.value,
      mobility_group: mobility,
    });
    if (!parsed.success) {
      onError(parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.createElder(householdId, parsed.data);
      setElderName("");
      setElderPhone("");
      setElderBirthParts({ day: "", month: "", year: "" });
      setMobility("independent");
      await onChanged();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới thêm được hồ sơ.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (elderId: number) => {
    onError(null);
    const bdate = buildBirthDateIso(editBirthParts);
    if (bdate.error) {
      onError(bdate.error);
      return;
    }
    const parsed = ElderPatchSchema.safeParse({
      display_name: editName.trim(),
      phone: editPhone.trim() || null,
      birth_date: bdate.value,
      mobility_group: editMobility,
    });
    if (!parsed.success) {
      onError(parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.patchElder(elderId, parsed.data);
      setEditingId(null);
      await onChanged();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới sửa được hồ sơ.");
    } finally {
      setBusy(false);
    }
  };

  const renderMobilityPills = (value: MobilityGroup, onSelect: (v: MobilityGroup) => void) => (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {MOBILITY_OPTIONS.map((opt) => {
        const sel = value === opt.value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            onPress={() => onSelect(opt.value)}
            style={{
              flex: 1,
              minHeight: 40,
              borderRadius: LUMO_RADIUS.button,
              backgroundColor: sel ? colors.accentSoft : colors.bgMuted,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 6,
            }}
          >
            <AppText variant="caption" style={{ textAlign: "center" }} color={sel ? colors.accentInk : colors.textSecondary}>
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View
      style={{
        borderTopWidth: hideTopBorder ? 0 : 1,
        borderTopColor: colors.border,
        paddingTop: hideTopBorder ? 0 : 12,
        gap: 10,
      }}
    >
      <AppText variant="label">Danh sách Ba Mẹ</AppText>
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
              <ElderBirthDateInputs value={editBirthParts} onChange={setEditBirthParts} />
              {renderMobilityPills(editMobility, setEditMobility)}
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                <TouchButton size="sm" variant="ghost" onPress={() => setEditingId(null)}>Hủy</TouchButton>
                <TouchButton size="sm" loading={busy} onPress={() => void handleSaveEdit(el.id)}>Lưu</TouchButton>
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
                  {`${mobilityGroupLabelVi(el.mobility_group ?? "independent")}${
                    el.birth_date ? ` · Sinh nhật ${formatBirthDateVi(el.birth_date)}` : ""
                  }`}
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
                  setEditBirthParts(splitBirthDateParts(el.birth_date));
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
                  Alert.alert("Xóa hồ sơ Ba Mẹ?", `Bạn có chắc muốn xóa hồ sơ "${el.display_name}"?`, [
                    { text: "Hủy", style: "cancel" },
                    {
                      text: "Xóa",
                      style: "destructive",
                      onPress: () => {
                        onError(null);
                        setBusy(true);
                        void apiClient
                          .deleteElder(el.id)
                          .then(onChanged)
                          .catch((err) => onError(err instanceof ApiError ? err.message : "Chưa xóa được hồ sơ này."))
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
      <ElderBirthDateInputs value={elderBirthParts} onChange={setElderBirthParts} />
      {renderMobilityPills(mobility, setMobility)}
      <View style={{ alignItems: "flex-end" }}>
        <TouchButton size="sm" disabled={busy} icon={<Plus size={15} color={colors.onAccent} />} onPress={() => void handleAddElder()}>
          Thêm
        </TouchButton>
      </View>
    </View>
  );
}
