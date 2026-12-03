import React, { useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, View, type ViewStyle } from "react-native";
import { Check, Plus, QrCode, Trash2 } from "lucide-react-native";
import {
  type BandOverview, BandPairRequestSchema, type ElderRead, type LumoColorPalette,
  LUMO_RADIUS, LUMO_TOUCH_TARGETS, parseBandQrPayload, type WearMode,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { EldersSection } from "@/features/thiet-bi/EldersSection";
import { NearFieldBandBanner } from "@/features/thiet-bi/NearFieldBandBanner";
import { ApiError, apiClient } from "@/lib/api-client";
import { resolveSuggestedBandSlot } from "@/lib/format";

const pillStyle = (selected: boolean, radius: number, colors: LumoColorPalette, flex?: number, disabled?: boolean): ViewStyle => ({
  flex, minHeight: LUMO_TOUCH_TARGETS.min, borderRadius: radius, borderWidth: 1,
  borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accentSoft : colors.surface,
  paddingHorizontal: 12, paddingVertical: 6, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.45 : 1,
});

interface BandManagerCardProps {
  householdId: number;
  hubId: number | null;
  bands: BandOverview[];
  elders: ElderRead[];
  scannedMac?: string;
  showElders?: boolean;
  embedded?: boolean;
  onChanged: () => Promise<void>;
  onOpenBandScanner: () => void;
}

export function BandManagerCard({
  householdId, hubId, bands, elders, scannedMac, showElders = true, embedded = false, onChanged, onOpenBandScanner,
}: BandManagerCardProps) {
  const { colors } = useLumoTheme();
  const occupiedSlots = useMemo(() => bands.map((b) => b.slot_index), [bands]);
  const [slotIndex, setSlotIndex] = useState<1 | 2>(() => resolveSuggestedBandSlot(null, bands.map((b) => b.slot_index)));
  const [macInput, setMacInput] = useState("");
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [showPairForm, setShowPairForm] = useState(() => bands.length === 0 || Boolean(scannedMac));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (scannedMac) {
      setMacInput(scannedMac);
      setShowPairForm(true);
    }
  }, [scannedMac]);

  useEffect(() => {
    if (bands.length === 0) setShowPairForm(true);
    setSlotIndex((cur) => (occupiedSlots.includes(cur) ? resolveSuggestedBandSlot(null, occupiedSlots) : cur));
  }, [occupiedSlots, bands.length]);

  const handlePairBand = async () => {
    if (!hubId) return;
    setFeedback(null);
    const cleanMac = parseBandQrPayload(macInput) ?? macInput.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({ slot_index: slotIndex, ble_mac: cleanMac, wear_mode: wearMode });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mã ghép nối Band chưa đúng." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      setMacInput("");
      setShowPairForm(false);
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã ghép Band ${slotIndex} thành công.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể ghép Band." });
    } finally {
      setBusy(false);
    }
  };

  const handlePatchBand = async (bandId: number, patch: { wear_mode?: WearMode; elder_profile_id?: number | null }) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.patchBand(bandId, patch);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã cập nhật thiết lập Band." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa cập nhật được Band." });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBand = async (bandId: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.deleteBand(bandId);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã gỡ Band khỏi Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Band." });
    } finally {
      setBusy(false);
    }
  };

  const showTopHeader = !embedded || showElders;

  const content = (
    <View style={{ gap: 12 }}>
      {showTopHeader ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Image
            source={require("../../../assets/images/band-wrist.webp")}
            accessibilityLabel="Band đeo tay và mặt dây chuyền LUMO Band không nút bấm"
            style={{ width: 54, height: 54, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.surfaceElevated }}
          />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="h2">Hồ sơ Ba Mẹ & LUMO Band</AppText>
            <AppText variant="secondary">Hỗ trợ tối đa 2 LUMO Band không nút bấm.</AppText>
          </View>
        </View>
      ) : bands.length === 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Image
            source={require("../../../assets/images/band-wrist.webp")}
            accessibilityLabel="LUMO Band"
            style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.bgMuted }}
          />
          <AppText variant="secondary" style={{ flex: 1 }}>
            Mỗi LUMO Hub kết nối tối đa 2 LUMO Band đeo tay hoặc đeo cổ cho ba mẹ.
          </AppText>
        </View>
      ) : null}

      {showElders ? (
        <EldersSection householdId={householdId} elders={elders} busy={busy} setBusy={setBusy} onChanged={onChanged} onFeedback={setFeedback} />
      ) : null}

      {hubId ? (
        <View style={{ borderTopWidth: showElders ? 1 : 0, borderTopColor: colors.border, paddingTop: showElders ? 12 : 0, gap: 10 }}>
          {showTopHeader ? <AppText variant="label">LUMO Band đã ghép nối</AppText> : null}
          <NearFieldBandBanner hubId={hubId} occupiedSlots={occupiedSlots} onPaired={onChanged} onFeedback={setFeedback} />
          {bands.map((b, idx) => (
            <View
              key={b.id}
              style={{
                gap: 10,
                borderTopWidth: idx > 0 ? 1 : 0,
                borderTopColor: colors.border,
                paddingTop: idx > 0 ? 12 : 0,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Image
                  source={b.wear_mode === "chest_pendant" ? require("../../../assets/images/band-pendant.webp") : require("../../../assets/images/band-wrist.webp")}
                  accessibilityLabel={b.wear_mode === "chest_pendant" ? "Band đeo cổ" : "Band đeo tay"}
                  style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.bgMuted }}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="label" numberOfLines={1}>{b.elder_name || "Chưa gán"}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {`Band ${b.slot_index} · Pin ${b.battery_pct ?? "--"}%`}
                  </AppText>
                </View>
                <StatusBadge tone={b.is_ble_connected ? "safe" : "offline"} label={b.is_ble_connected ? "Đang kết nối" : "Ngoại tuyến"} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Gỡ Band ${b.slot_index}`}
                  disabled={busy}
                  onPress={() => Alert.alert("Gỡ LUMO Band?", `Bạn có chắc muốn gỡ Band ${b.slot_index} (${b.elder_name || "Chưa gán"}) khỏi LUMO Hub?`, [{ text: "Hủy", style: "cancel" }, { text: "Gỡ Band", style: "destructive", onPress: () => void handleRemoveBand(b.id) }])}
                  style={{ minWidth: 40, minHeight: 40, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", opacity: busy ? 0.45 : 1 }}
                >
                  <Trash2 size={17} color={colors.dangerInk} />
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.pill, padding: 3, gap: 4 }}>
                {(["wrist_band", "chest_pendant"] as const).map((wm) => {
                  const selected = b.wear_mode === wm;
                  return (
                    <Pressable
                      key={wm}
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => !selected && void handlePatchBand(b.id, { wear_mode: wm })}
                      style={{ flex: 1, minHeight: 38, borderRadius: LUMO_RADIUS.pill, backgroundColor: selected ? colors.accent : "transparent", alignItems: "center", justifyContent: "center" }}
                    >
                      <AppText variant="caption" color={selected ? colors.onAccent : colors.textSecondary}>
                        {wm === "wrist_band" ? "Đeo tay" : "Đeo cổ"}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {elders.length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                  <AppText variant="caption" color={colors.textMuted}>Gán cho:</AppText>
                  {elders.map((el) => {
                    const assigned = b.elder_profile_id === el.id;
                    const takenByOther = bands.some((o) => o.id !== b.id && o.elder_profile_id === el.id);
                    return (
                      <Pressable
                        key={el.id}
                        accessibilityRole="button"
                        disabled={busy || takenByOther}
                        onPress={() => void handlePatchBand(b.id, { elder_profile_id: assigned ? null : el.id })}
                        style={{
                          flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36,
                          borderRadius: LUMO_RADIUS.pill, paddingHorizontal: 11,
                          backgroundColor: assigned ? colors.accentSoft : colors.bgMuted,
                          opacity: takenByOther ? 0.45 : 1,
                        }}
                      >
                        {assigned ? <Check size={13} color={colors.accentInk} /> : null}
                        <AppText variant="caption" color={assigned ? colors.accentInk : colors.textSecondary}>{el.display_name}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ))}

          {bands.length < 2 ? (
            bands.length === 1 && !showPairForm ? (
              <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
                <TouchButton variant="secondary" fullWidth icon={<Plus size={16} color={colors.accentInk} />} onPress={() => setShowPairForm(true)}>
                  Ghép thêm LUMO Band thứ 2
                </TouchButton>
              </View>
            ) : (
              <View style={{ borderTopWidth: bands.length > 0 ? 1 : 0, borderTopColor: colors.border, paddingTop: bands.length > 0 ? 12 : 0, gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <AppText variant="label">Ghép LUMO Band mới</AppText>
                  {bands.length > 0 ? (
                    <Pressable accessibilityRole="button" onPress={() => setShowPairForm(false)} style={{ paddingHorizontal: 6, paddingVertical: 4 }}>
                      <AppText variant="caption" color={colors.textMuted}>Thu gọn</AppText>
                    </Pressable>
                  ) : null}
                </View>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {([1, 2] as const).map((slot) => {
                    const taken = occupiedSlots.includes(slot);
                    return (
                      <Pressable key={slot} accessibilityRole="button" disabled={taken} onPress={() => setSlotIndex(slot)} style={pillStyle(slotIndex === slot, LUMO_RADIUS.pill, colors, 1, taken)}>
                        <AppText variant="label" color={slotIndex === slot ? colors.accentInk : colors.textSecondary}>{`Band ${slot}`}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["wrist_band", "chest_pendant"] as const).map((wm) => (
                    <Pressable key={wm} accessibilityRole="button" onPress={() => setWearMode(wm)} style={pillStyle(wearMode === wm, LUMO_RADIUS.pill, colors, 1)}>
                      <AppText variant="caption" color={wearMode === wm ? colors.accentInk : colors.textSecondary}>{wm === "wrist_band" ? "Đeo tay" : "Đeo cổ"}</AppText>
                    </Pressable>
                  ))}
                </View>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                  <AppTextInput flex={1} value={macInput} onChangeText={setMacInput} autoCapitalize="characters" placeholder="Nhập mã định danh trên Band" />
                  <TouchButton variant="secondary" accessibilityLabel="Quét QR Band" icon={<QrCode size={18} color={colors.accentInk} />} onPress={onOpenBandScanner}>Quét QR</TouchButton>
                </View>
                <TouchButton fullWidth loading={busy} onPress={() => void handlePairBand()}>{`Ghép vào Band ${slotIndex}`}</TouchButton>
              </View>
            )
          ) : null}
        </View>
      ) : !showElders ? (
        <View style={{ gap: 6, paddingVertical: 4 }}>
          <AppText variant="label">Chưa có LUMO Hub</AppText>
          <AppText variant="caption">Hãy ghép nối LUMO Hub trước khi thêm hoặc quản lý LUMO Band.</AppText>
        </View>
      ) : null}

      {feedback ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{feedback.msg}</AppText>
        </View>
      ) : null}
    </View>
  );

  return embedded ? content : <SurfaceCard>{content}</SurfaceCard>;
}