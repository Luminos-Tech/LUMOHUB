import React, { useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, View, type ViewStyle } from "react-native";
import { Check, Plus, QrCode, Trash2 } from "lucide-react-native";
import {
  type BandOverview, BandPairRequestSchema, type ElderRead, type LumoColorPalette,
  LUMO_RADIUS, LUMO_TOUCH_TARGETS, parseBandQrPayload, type WearMode,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { DeviceAvatarBadge } from "@/components/ui/DeviceAvatarBadge";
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    setErrorMsg(null);
    const cleanMac = parseBandQrPayload(macInput) ?? macInput.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({ slot_index: slotIndex, ble_mac: cleanMac, wear_mode: wearMode });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Mã ghép nối Band chưa đúng.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      setMacInput("");
      setShowPairForm(false);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể ghép Band.");
    } finally {
      setBusy(false);
    }
  };

  const handlePatchBand = async (bandId: number, patch: { wear_mode?: WearMode; elder_profile_id?: number | null }) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.patchBand(bandId, patch);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa cập nhật được Band.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBand = async (bandId: number) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.deleteBand(bandId);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được Band.");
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
            accessibilityLabel="LUMO Band"
            style={{ width: 54, height: 54, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.surfaceElevated }}
          />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="h2">Ba Mẹ & LUMO Band</AppText>
            <AppText variant="secondary">Tối đa 2 Band</AppText>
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
            Kết nối tối đa 2 Band cho ba và mẹ.
          </AppText>
        </View>
      ) : null}

      {showElders ? (
        <EldersSection householdId={householdId} elders={elders} busy={busy} setBusy={setBusy} onChanged={onChanged} onError={setErrorMsg} />
      ) : null}

      {hubId ? (
        <View style={{ borderTopWidth: showElders ? 1 : 0, borderTopColor: colors.border, paddingTop: showElders ? 12 : 0, gap: 10 }}>
          {showTopHeader ? <AppText variant="label">LUMO Band đã ghép nối</AppText> : null}
          <NearFieldBandBanner embedded hubId={hubId} occupiedSlots={occupiedSlots} onPaired={onChanged} onError={setErrorMsg} />
          {bands.map((b, idx) => (
            <View
              key={b.id}
              style={{
                paddingTop: idx > 0 ? 12 : 0,
                paddingBottom: 12,
                borderTopWidth: idx > 0 ? 1 : 0,
                borderTopColor: colors.border,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <DeviceAvatarBadge
                  source={b.wear_mode === "chest_pendant" ? require("../../../assets/images/band-pendant.webp") : require("../../../assets/images/band-wrist.webp")}
                  accessibilityLabel={b.wear_mode === "chest_pendant" ? "Đeo cổ" : "Đeo tay"}
                  status={b.is_ble_connected ? "online" : "offline"}
                  dimmed={!b.is_ble_connected}
                  size={44}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="label" numberOfLines={1}>{b.elder_name || "Chưa gán"}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {`Band ${b.slot_index} · Pin ${b.battery_pct ?? "--"}% · ${b.is_ble_connected ? "Đang kết nối" : "Chưa kết nối"}`}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Gỡ Band ${b.slot_index}`}
                  disabled={busy}
                  onPress={() => Alert.alert("Gỡ Band?", `Gỡ Band ${b.slot_index} khỏi Hub?`, [{ text: "Hủy", style: "cancel" }, { text: "Gỡ", style: "destructive", onPress: () => void handleRemoveBand(b.id) }])}
                  style={{ width: 36, height: 36, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", opacity: busy ? 0.45 : 1 }}
                >
                  <Trash2 size={17} color={colors.dangerInk} />
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: LUMO_RADIUS.pill, padding: 2, gap: 2 }}>
                  {(["wrist_band", "chest_pendant"] as const).map((wm) => {
                    const selected = b.wear_mode === wm;
                    return (
                      <Pressable
                        key={wm}
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => !selected && void handlePatchBand(b.id, { wear_mode: wm })}
                        style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: LUMO_RADIUS.pill, backgroundColor: selected ? colors.surface : "transparent", alignItems: "center", justifyContent: "center" }}
                      >
                        <AppText variant="caption" color={selected ? colors.accentInk : colors.textSecondary}>
                          {wm === "wrist_band" ? "Đeo tay" : "Đeo cổ"}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {elders.length > 0 ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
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
                            flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32,
                            borderRadius: LUMO_RADIUS.pill, paddingHorizontal: 10,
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
            </View>
          ))}

          {bands.length < 2 ? (
            bands.length === 1 && !showPairForm ? (
              <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, alignItems: "flex-end" }}>
                <TouchButton size="sm" variant="secondary" icon={<Plus size={15} color={colors.accentInk} />} onPress={() => setShowPairForm(true)}>
                  Ghép Band 2
                </TouchButton>
              </View>
            ) : (
              <View style={{ borderTopWidth: bands.length > 0 ? 1 : 0, borderTopColor: colors.border, paddingTop: bands.length > 0 ? 12 : 0, gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <AppText variant="label">Ghép Band</AppText>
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
                  <AppTextInput flex={1} value={macInput} onChangeText={setMacInput} autoCapitalize="characters" placeholder="Mã trên Band" />
                  <TouchButton size="sm" variant="secondary" accessibilityLabel="Quét QR Band" icon={<QrCode size={16} color={colors.accentInk} />} onPress={onOpenBandScanner}>Quét QR</TouchButton>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <TouchButton size="sm" loading={busy} onPress={() => void handlePairBand()}>{`Ghép Band ${slotIndex}`}</TouchButton>
                </View>
              </View>
            )
          ) : null}
        </View>
      ) : !showElders ? (
        <View style={{ gap: 6, paddingVertical: 4 }}>
          <AppText variant="label">Chưa có LUMO Hub</AppText>
          <AppText variant="caption">Hãy ghép nối LUMO Hub trước.</AppText>
        </View>
      ) : null}

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>{errorMsg}</AppText>
        </View>
      ) : null}
    </View>
  );

  return embedded ? content : <SurfaceCard>{content}</SurfaceCard>;
}