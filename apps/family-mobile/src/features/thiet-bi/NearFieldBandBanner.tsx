import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { BluetoothSearching, Link2, X } from "lucide-react-native";
import {
  BandPairRequestSchema,
  LUMO_RADIUS,
  LUMO_TOUCH_TARGETS,
  type WearMode,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ApiError, apiClient } from "@/lib/api-client";
import { resolveSuggestedBandSlot } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";

interface NearFieldBandBannerProps {
  hubId: number;
  occupiedSlots: readonly number[];
  onPaired: () => Promise<void>;
  onFeedback: (feedback: { type: "ok" | "err"; msg: string }) => void;
}

const WEAR_MODES: readonly { value: WearMode; label: string }[] = [
  { value: "wrist_band", label: "Đeo cổ tay" },
  { value: "chest_pendant", label: "Dây chuyền đeo cổ" },
];

export function NearFieldBandBanner({
  hubId,
  occupiedSlots,
  onPaired,
  onFeedback,
}: NearFieldBandBannerProps) {
  const { colors } = useLumoTheme();
  const discovery = useFamilyStore((s) => s.recentBandDiscovery);
  const clearBandDiscovery = useFamilyStore((s) => s.clearBandDiscovery);
  const reducedMotion = useReducedMotion();

  const occupied1 = occupiedSlots.includes(1);
  const occupied2 = occupiedSlots.includes(2);
  const suggestedSlot = resolveSuggestedBandSlot(
    discovery?.suggested_slot,
    occupied1 || occupied2 ? [occupied1 ? 1 : 0, occupied2 ? 2 : 0] : []
  );

  const [slotIndex, setSlotIndex] = useState<1 | 2>(suggestedSlot);
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!discovery) return;
    const occupied: number[] = [];
    if (occupied1) occupied.push(1);
    if (occupied2) occupied.push(2);
    setSlotIndex(resolveSuggestedBandSlot(discovery.suggested_slot, occupied));
  }, [discovery, occupied1, occupied2]);

  if (!discovery || discovery.hub_id !== hubId) {
    return null;
  }

  const normalizedMac = discovery.ble_mac.trim().toUpperCase();
  const deviceTitle = discovery.device_name?.trim() || "LUMO Band";

  const handlePairDiscovered = async () => {
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: normalizedMac,
      wear_mode: wearMode,
    });
    if (!parsed.success) {
      onFeedback({
        type: "err",
        msg: parsed.error.issues[0]?.message ?? "Thông tin vòng đeo phát hiện chưa hợp lệ.",
      });
      return;
    }

    setBusy(true);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      clearBandDiscovery();
      await onPaired();
      onFeedback({
        type: "ok",
        msg: `Đã ghép nối ${deviceTitle} vào vị trí Vòng đeo ${slotIndex}.`,
      });
    } catch (err) {
      onFeedback({
        type: "err",
        msg:
          err instanceof ApiError
            ? err.message
            : "Chưa ghép nối được vòng đeo vừa tìm thấy. Vui lòng thử lại.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        borderRadius: LUMO_RADIUS.subcard,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surfaceElevated,
        padding: 14,
        gap: 12,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ paddingTop: 2 }}>
          <BluetoothSearching size={20} color={colors.accentInk} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <AppText variant="label">Phát hiện {deviceTitle} ở gần</AppText>
            <StatusBadge tone="accent" label="Gần Hub" pulse={!reducedMotion} />
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            Vòng đeo LUMO Band · Sẵn sàng ghép nối 1 chạm
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ẩn gợi ý vòng đeo vừa tìm thấy"
          disabled={busy}
          onPress={clearBandDiscovery}
          style={{
            minWidth: LUMO_TOUCH_TARGETS.min,
            minHeight: LUMO_TOUCH_TARGETS.min,
            borderRadius: LUMO_RADIUS.button,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        {([1, 2] as const).map((slot) => {
          const selected = slotIndex === slot;
          const isSuggested = suggestedSlot === slot;
          return (
            <Pressable
              key={slot}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: busy }}
              disabled={busy}
              onPress={() => setSlotIndex(slot)}
              style={{
                flex: 1,
                minHeight: LUMO_TOUCH_TARGETS.min,
                borderRadius: LUMO_RADIUS.button,
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: selected ? colors.accentSoft : colors.surface,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 10,
              }}
            >
              <AppText variant="caption" color={selected ? colors.accentInk : colors.textSecondary}>
                {isSuggested ? `Vị trí ${slot} (Gợi ý)` : `Vị trí ${slot}`}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        {WEAR_MODES.map((mode) => {
          const selected = wearMode === mode.value;
          return (
            <Pressable
              key={mode.value}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: busy }}
              disabled={busy}
              onPress={() => setWearMode(mode.value)}
              style={{
                flex: 1,
                minHeight: LUMO_TOUCH_TARGETS.min,
                borderRadius: LUMO_RADIUS.button,
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: selected ? colors.accentSoft : colors.surface,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 10,
              }}
            >
              <AppText variant="caption" color={selected ? colors.accentInk : colors.textSecondary}>
                {mode.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <TouchButton
        fullWidth
        loading={busy}
        icon={<Link2 size={18} color={colors.onAccent} />}
        onPress={() => void handlePairDiscovered()}
      >
        Ghép nối vòng vừa tìm thấy
      </TouchButton>
    </View>
  );
}
