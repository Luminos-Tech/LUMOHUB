import React from "react";
import { Image, Pressable, View, type ViewStyle } from "react-native";
import { CheckCircle2, RotateCcw, Watch } from "lucide-react-native";
import {
  type ElderRead,
  type LumoColorPalette,
  LUMO_RADIUS,
  LUMO_TOUCH_TARGETS,
  type WearMode,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

export type ScannedQrTarget =
  | { kind: "hub"; serial_code: string; claim_pin: string }
  | { kind: "band"; ble_mac: string };

interface ScannedPairConfirmCardProps {
  scanned: ScannedQrTarget;
  hasHub: boolean;
  elders: ElderRead[];
  assignedElderIds: Set<number>;
  slotIndex: 1 | 2;
  setSlotIndex: (slot: 1 | 2) => void;
  wearMode: WearMode;
  setWearMode: (mode: WearMode) => void;
  elderId: number | null;
  setElderId: (id: number | null) => void;
  busy: boolean;
  onRescan: () => void;
  onConfirmHub: () => Promise<void>;
  onConfirmBand: () => Promise<void>;
}

const pill = (selected: boolean, colors: LumoColorPalette): ViewStyle => ({
  minHeight: LUMO_TOUCH_TARGETS.min,
  borderRadius: LUMO_RADIUS.button,
  borderWidth: 1,
  borderColor: selected ? colors.accent : colors.border,
  backgroundColor: selected ? colors.accentSoft : colors.surface,
  paddingHorizontal: 12,
  alignItems: "center",
  justifyContent: "center",
});

export function ScannedPairConfirmCard({
  scanned,
  hasHub,
  elders,
  assignedElderIds,
  slotIndex,
  setSlotIndex,
  wearMode,
  setWearMode,
  elderId,
  setElderId,
  busy,
  onRescan,
  onConfirmHub,
  onConfirmBand,
}: ScannedPairConfirmCardProps) {
  const { colors } = useLumoTheme();

  return (
    <SurfaceCard style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <StatusBadge tone="safe" label="Đã đọc được mã QR LUMO" />
        <TouchButton
          variant="ghost"
          size="sm"
          style={{ flexShrink: 0 }}
          icon={<RotateCcw size={15} color={colors.textSecondary} />}
          onPress={onRescan}
        >
          Quét lại
        </TouchButton>
      </View>

      {scanned.kind === "hub" ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Image
              source={require("../../../assets/images/hub-front-hero.webp")}
              accessibilityLabel="LUMO Hub"
              style={{ width: 64, height: 64, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.border, flexShrink: 0 }}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <AppText variant="h2">LUMO Hub</AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                Mã máy {scanned.serial_code} · PIN ****{scanned.claim_pin.slice(-4)}
              </AppText>
            </View>
          </View>
          <TouchButton
            size="lg"
            fullWidth
            loading={busy}
            icon={<CheckCircle2 size={18} color={colors.onAccent} />}
            onPress={() => void onConfirmHub()}
          >
            Xác nhận ghép LUMO Hub
          </TouchButton>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Image
              source={
                wearMode === "chest_pendant"
                  ? require("../../../assets/images/band-pendant.webp")
                  : require("../../../assets/images/band-wrist.webp")
              }
              accessibilityLabel="LUMO Band"
              style={{ width: 64, height: 64, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.border, flexShrink: 0 }}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <AppText variant="h2">LUMO Band</AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                Thiết bị đeo thông minh · Sẵn sàng ghép nối
              </AppText>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            {([1, 2] as const).map((s) => (
              <Pressable key={s} accessibilityRole="button" onPress={() => setSlotIndex(s)} style={[pill(slotIndex === s, colors), { flex: 1 }]}>
                <AppText variant="caption" color={slotIndex === s ? colors.accentInk : colors.textSecondary}>
                  Band {s}
                </AppText>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["wrist_band", "chest_pendant"] as const).map((wm) => (
              <Pressable key={wm} accessibilityRole="button" onPress={() => setWearMode(wm)} style={[pill(wearMode === wm, colors), { flex: 1 }]}>
                <AppText variant="caption" numberOfLines={1} color={wearMode === wm ? colors.accentInk : colors.textSecondary}>
                  {wm === "wrist_band" ? "Band đeo tay" : "Band đeo cổ"}
                </AppText>
              </Pressable>
            ))}
          </View>

          {elders.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              <Pressable accessibilityRole="button" onPress={() => setElderId(null)} style={pill(elderId === null, colors)}>
                <AppText variant="caption" color={elderId === null ? colors.accentInk : colors.textSecondary}>
                  Gán sau
                </AppText>
              </Pressable>
              {elders.map((el) => {
                const taken = assignedElderIds.has(el.id);
                const selected = elderId === el.id;
                return (
                  <Pressable
                    key={el.id}
                    accessibilityRole="button"
                    disabled={taken}
                    onPress={() => setElderId(el.id)}
                    style={[pill(selected, colors), taken ? { opacity: 0.45 } : null]}
                  >
                    <AppText variant="caption" numberOfLines={1} color={selected ? colors.accentInk : colors.textSecondary}>
                      {el.display_name}{taken ? " (đã có)" : ""}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <TouchButton
            size="lg"
            fullWidth
            disabled={!hasHub}
            loading={busy}
            icon={<Watch size={18} color={colors.onAccent} />}
            onPress={() => void onConfirmBand()}
          >
            {hasHub ? `Xác nhận ghép vào vị trí ${slotIndex}` : "Cần ghép LUMO Hub trước"}
          </TouchButton>
        </View>
      )}
    </SurfaceCard>
  );
}
