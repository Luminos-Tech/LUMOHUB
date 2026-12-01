import React, { useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, View, type ViewStyle } from "react-native";
import { QrCode } from "lucide-react-native";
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
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (scannedMac) setMacInput(scannedMac);
  }, [scannedMac]);

  useEffect(() => {
    setSlotIndex((cur) => (occupiedSlots.includes(cur) ? resolveSuggestedBandSlot(null, occupiedSlots) : cur));
  }, [occupiedSlots]);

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

  const content = (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Image
          source={require("../../../assets/images/band-wrist.webp")}
          accessibilityLabel="Band đeo tay và mặt dây chuyền LUMO Band không nút bấm"
          style={{ width: 68, height: 68, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border }}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <AppText variant="h2">{showElders ? "Hồ sơ Ba Mẹ & LUMO Band" : "Quản lý LUMO Band"}</AppText>
          <AppText variant="secondary">Thiết kế không nút bấm, mỗi Hub hỗ trợ tối đa 2 Band đeo tay hoặc dây chuyền.</AppText>
        </View>
      </View>

      {showElders ? (
        <EldersSection householdId={householdId} elders={elders} busy={busy} setBusy={setBusy} onChanged={onChanged} onFeedback={setFeedback} />
      ) : null}

      {hubId ? (
        <View style={{ borderTopWidth: showElders ? 1 : 0, borderTopColor: colors.border, paddingTop: showElders ? 12 : 0, gap: 10 }}>
          <AppText variant="label">LUMO Band đã ghép nối</AppText>
          <NearFieldBandBanner hubId={hubId} occupiedSlots={occupiedSlots} onPaired={onChanged} onFeedback={setFeedback} />
          {bands.map((b) => (
            <SurfaceCard key={b.id} elevated style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Image
                  source={b.wear_mode === "chest_pendant" ? require("../../../assets/images/band-pendant.webp") : require("../../../assets/images/band-wrist.webp")}
                  accessibilityLabel={b.wear_mode === "chest_pendant" ? "Band đeo cổ" : "Band đeo cổ tay"}
                  style={{ width: 42, height: 42, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="label">{`Band ${b.slot_index} · ${b.elder_name} · Pin ${b.battery_pct ?? "--"}%`}</AppText>
                </View>
                <StatusBadge tone={b.is_ble_connected ? "safe" : "offline"} label={b.is_ble_connected ? "Đang kết nối" : "Chưa thấy tín hiệu"} />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {(["wrist_band", "chest_pendant"] as const).map((wm) => {
                  const selected = b.wear_mode === wm;
                  return (
                    <Pressable key={wm} accessibilityRole="button" disabled={busy} onPress={() => void handlePatchBand(b.id, { wear_mode: wm })} style={pillStyle(selected, LUMO_RADIUS.pill, colors)}>
                      <AppText variant="caption" color={selected ? colors.accentInk : colors.textSecondary}>{wm === "wrist_band" ? "Đeo cổ tay" : "Đeo cổ"}</AppText>
                    </Pressable>
                  );
                })}
                {elders.map((el) => {
                  const assigned = b.elder_profile_id === el.id;
                  const takenByOther = bands.some((o) => o.id !== b.id && o.elder_profile_id === el.id);
                  return (
                    <Pressable key={el.id} accessibilityRole="button" disabled={busy || takenByOther} onPress={() => void handlePatchBand(b.id, { elder_profile_id: assigned ? null : el.id })} style={pillStyle(assigned, LUMO_RADIUS.pill, colors, undefined, takenByOther)}>
                      <AppText variant="caption" color={assigned ? colors.accentInk : colors.textSecondary}>
                        {assigned ? `✓ ${el.display_name}` : takenByOther ? `${el.display_name} (Band khác)` : `Gán ${el.display_name}`}
                      </AppText>
                    </Pressable>
                  );
                })}
                <TouchButton variant="ghost" disabled={busy} onPress={() => Alert.alert("Gỡ LUMO Band?", `Bạn có chắc muốn gỡ Band ${b.slot_index} (${b.elder_name}) khỏi LUMO Hub?`, [{ text: "Hủy", style: "cancel" }, { text: "Gỡ Band", style: "destructive", onPress: () => void handleRemoveBand(b.id) }])}>
                  <AppText variant="caption" color={colors.dangerInk}>Gỡ Band</AppText>
                </TouchButton>
              </View>
            </SurfaceCard>
          ))}

          {bands.length < 2 ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {([1, 2] as const).map((slot) => {
                  const taken = occupiedSlots.includes(slot);
                  return (
                    <Pressable key={slot} accessibilityRole="button" disabled={taken} onPress={() => setSlotIndex(slot)} style={pillStyle(slotIndex === slot, LUMO_RADIUS.button, colors, 1, taken)}>
                      <AppText variant="label" color={slotIndex === slot ? colors.accentInk : colors.textSecondary}>
                        {taken ? `Band ${slot} (Đã dùng)` : `Band ${slot}`}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["wrist_band", "chest_pendant"] as const).map((wm) => (
                  <Pressable key={wm} accessibilityRole="button" onPress={() => setWearMode(wm)} style={pillStyle(wearMode === wm, LUMO_RADIUS.button, colors, 1)}>
                    <AppText variant="caption" color={wearMode === wm ? colors.accentInk : colors.textSecondary}>{wm === "wrist_band" ? "Đeo cổ tay" : "Band đeo cổ"}</AppText>
                  </Pressable>
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <AppTextInput flex={1} value={macInput} onChangeText={setMacInput} autoCapitalize="characters" placeholder="Nhập mã trên tem Band" />
                <TouchButton variant="secondary" accessibilityLabel="Quét QR Band" icon={<QrCode size={18} color={colors.accentInk} />} onPress={onOpenBandScanner}>Quét QR</TouchButton>
              </View>
              <TouchButton fullWidth loading={busy} onPress={() => void handlePairBand()}>{`Ghép vào vị trí Band ${slotIndex}`}</TouchButton>
              <AppText variant="caption">Mẹo dự phòng: bấm nhanh 3 lần nút giữa trên Hub (đèn tím) rồi đặt Band sát Hub trong 20cm.</AppText>
            </View>
          ) : null}
        </View>
      ) : !showElders ? (
        <SurfaceCard elevated style={{ gap: 6 }}>
          <AppText variant="label">Chưa có LUMO Hub</AppText>
          <AppText variant="caption">Hãy ghép nối LUMO Hub trước khi thêm hoặc quản lý LUMO Band.</AppText>
        </SurfaceCard>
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