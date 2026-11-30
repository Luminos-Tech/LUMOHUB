import React, { useEffect, useMemo, useState } from "react";
import { Image, Pressable, View, type ViewStyle } from "react-native";
import { QrCode } from "lucide-react-native";
import {
  type BandOverview,
  BandPairRequestSchema,
  type ElderRead,
  LUMO_COLORS,
  LUMO_RADIUS,
  LUMO_TOUCH_TARGETS,
  parseBandQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { EldersSection } from "@/features/thiet-bi/EldersSection";
import { NearFieldBandBanner } from "@/features/thiet-bi/NearFieldBandBanner";
import { ApiError, apiClient } from "@/lib/api-client";

const pillStyle = (selected: boolean, radius: number, flex?: number): ViewStyle => ({
  flex,
  minHeight: LUMO_TOUCH_TARGETS.min,
  borderRadius: radius,
  borderWidth: 1,
  borderColor: selected ? LUMO_COLORS.accent : LUMO_COLORS.border,
  backgroundColor: selected ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
  paddingHorizontal: 12,
  alignItems: "center",
  justifyContent: "center",
});

interface BandManagerCardProps {
  householdId: number;
  hubId: number | null;
  bands: BandOverview[];
  elders: ElderRead[];
  scannedMac?: string;
  showElders?: boolean;
  onChanged: () => Promise<void>;
  onOpenBandScanner: () => void;
}

export function BandManagerCard({
  householdId,
  hubId,
  bands,
  elders,
  scannedMac,
  showElders = true,
  onChanged,
  onOpenBandScanner,
}: BandManagerCardProps) {
  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [macInput, setMacInput] = useState("");
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const occupiedSlots = useMemo(() => bands.map((b) => b.slot_index), [bands]);

  useEffect(() => {
    if (scannedMac) setMacInput(scannedMac);
  }, [scannedMac]);

  const handlePairBand = async () => {
    if (!hubId) return;
    setFeedback(null);
    const cleanMac = parseBandQrPayload(macInput) ?? macInput.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: cleanMac,
      wear_mode: wearMode,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Địa chỉ MAC chưa đúng." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      setMacInput("");
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Band v2 vào khe ${slotIndex}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể ghép vòng đeo." });
    } finally {
      setBusy(false);
    }
  };

  const handlePatchBand = async (
    bandId: number,
    patch: { wear_mode?: WearMode; elder_profile_id?: number | null }
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.patchBand(bandId, patch);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã cập nhật thiết lập vòng đeo." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa cập nhật được vòng đeo." });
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
      setFeedback({ type: "ok", msg: "Đã gỡ vòng đeo khỏi Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chỉ chủ hộ mới gỡ được vòng đeo." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Image
          source={require("../../../assets/images/band-wrist.webp")}
          accessibilityLabel="Vòng đeo tay và mặt dây chuyền LUMO Band v2 không nút bấm"
          style={{
            width: 72,
            height: 72,
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: LUMO_COLORS.surfaceElevated,
            borderWidth: 1,
            borderColor: LUMO_COLORS.border,
          }}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="h2">
            {showElders ? "Hồ sơ Ba Mẹ & LUMO Band v2" : "Quản lý LUMO Band v2"}
          </AppText>
          <AppText variant="secondary">
            Thiết kế không nút bấm, hỗ trợ tối đa 2 khe (slot 1/2) cho mỗi Hub.
          </AppText>
        </View>
      </View>

      {showElders ? (
        <EldersSection
          householdId={householdId}
          elders={elders}
          busy={busy}
          setBusy={setBusy}
          onChanged={onChanged}
          onFeedback={setFeedback}
        />
      ) : null}

      {hubId ? (
        <View style={{ borderTopWidth: 1, borderTopColor: LUMO_COLORS.border, paddingTop: 12, gap: 10 }}>
          <AppText variant="label">Vòng LUMO Band v2 đã ghép nối</AppText>
          <NearFieldBandBanner
            hubId={hubId}
            occupiedSlots={occupiedSlots}
            onPaired={onChanged}
            onFeedback={setFeedback}
          />
          {bands.map((b) => (
            <SurfaceCard key={b.id} elevated style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <AppText variant="label">
                  Khe {b.slot_index} · {b.elder_name} · Pin {b.battery_pct ?? "--"}%
                  {b.ble_mac ? ` (${b.ble_mac.slice(-5)})` : ""}
                </AppText>
                <StatusBadge
                  tone={b.is_ble_connected ? "safe" : "offline"}
                  label={b.is_ble_connected ? "BLE kết nối" : "Chưa kết nối"}
                />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {(["wrist_band", "chest_pendant"] as const).map((wm) => {
                  const selected = b.wear_mode === wm;
                  return (
                    <Pressable key={wm} accessibilityRole="button" disabled={busy} onPress={() => void handlePatchBand(b.id, { wear_mode: wm })} style={pillStyle(selected, LUMO_RADIUS.pill)}>
                      <AppText variant="caption" color={selected ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                        {wm === "wrist_band" ? "Đeo cổ tay" : "Đeo cổ"}
                      </AppText>
                    </Pressable>
                  );
                })}
                {elders.map((el) => {
                  const assigned = b.elder_profile_id === el.id;
                  return (
                    <Pressable key={el.id} accessibilityRole="button" disabled={busy} onPress={() => void handlePatchBand(b.id, { elder_profile_id: assigned ? null : el.id })} style={pillStyle(assigned, LUMO_RADIUS.pill)}>
                      <AppText variant="caption" color={assigned ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                        {assigned ? `✓ ${el.display_name}` : `Gán ${el.display_name}`}
                      </AppText>
                    </Pressable>
                  );
                })}
                <TouchButton variant="ghost" disabled={busy} onPress={() => void handleRemoveBand(b.id)}>
                  <AppText variant="caption" color={LUMO_COLORS.danger}>
                    Gỡ vòng
                  </AppText>
                </TouchButton>
              </View>
            </SurfaceCard>
          ))}

          {bands.length < 2 ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {([1, 2] as const).map((slot) => (
                  <Pressable
                    key={slot}
                    accessibilityRole="button"
                    onPress={() => setSlotIndex(slot)}
                    style={pillStyle(slotIndex === slot, LUMO_RADIUS.button, 1)}
                  >
                    <AppText variant="label" color={slotIndex === slot ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                      Khe Band {slot}
                    </AppText>
                  </Pressable>
                ))}
              </View>

              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["wrist_band", "chest_pendant"] as const).map((wm) => (
                  <Pressable
                    key={wm}
                    accessibilityRole="button"
                    onPress={() => setWearMode(wm)}
                    style={pillStyle(wearMode === wm, LUMO_RADIUS.button, 1)}
                  >
                    <AppText variant="caption" color={wearMode === wm ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                      {wm === "wrist_band" ? "Đeo cổ tay" : "Dây chuyền đeo cổ"}
                    </AppText>
                  </Pressable>
                ))}
              </View>

              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <AppTextInput
                  flex={1}
                  value={macInput}
                  onChangeText={setMacInput}
                  autoCapitalize="characters"
                  placeholder="LUMOBAND:AA:BB:CC:DD:EE:01"
                />
                <TouchButton
                  variant="secondary"
                  accessibilityLabel="Quét QR Band"
                  icon={<QrCode size={18} color={LUMO_COLORS.accent} />}
                  onPress={onOpenBandScanner}
                >
                  Quét QR
                </TouchButton>
              </View>

              <TouchButton fullWidth loading={busy} onPress={() => void handlePairBand()}>
                Ghép LUMO Band vào khe {slotIndex}
              </TouchButton>
              <AppText variant="caption">
                Mẹo dự phòng: bấm nhanh 3 lần nút giữa trên Hub (đèn Halo tím) rồi đặt vòng sát Hub trong 20cm.
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {feedback ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: feedback.type === "ok" ? LUMO_COLORS.safeSoft : LUMO_COLORS.dangerSoft,
            padding: 10,
          }}
        >
          <AppText variant="caption" color={feedback.type === "ok" ? LUMO_COLORS.safe : LUMO_COLORS.danger}>
            {feedback.msg}
          </AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
