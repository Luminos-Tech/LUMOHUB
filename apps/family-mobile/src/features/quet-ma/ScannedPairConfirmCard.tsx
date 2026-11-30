import React from "react";
import { Image, Pressable, View, type ViewStyle } from "react-native";
import { CheckCircle2, RotateCcw, Watch } from "lucide-react-native";
import {
  type ElderRead,
  LUMO_COLORS,
  LUMO_RADIUS,
  LUMO_TOUCH_TARGETS,
  type WearMode,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";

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

const pill = (selected: boolean): ViewStyle => ({
  minHeight: LUMO_TOUCH_TARGETS.min,
  borderRadius: LUMO_RADIUS.button,
  borderWidth: 1,
  borderColor: selected ? LUMO_COLORS.accent : LUMO_COLORS.border,
  backgroundColor: selected ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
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
  return (
    <SurfaceCard style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <StatusBadge tone="safe" label="Đã nhận diện mã QR LUMO" />
        <TouchButton
          variant="ghost"
          icon={<RotateCcw size={16} color={LUMO_COLORS.textSecondary} />}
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
              accessibilityLabel="LUMO Hub v2"
              style={{ width: 68, height: 68, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: LUMO_COLORS.border }}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="h2">LUMO Hub v2</AppText>
              <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
                Serial {scanned.serial_code} · PIN {scanned.claim_pin}
              </AppText>
            </View>
          </View>
          <TouchButton
            size="lg"
            fullWidth
            loading={busy}
            icon={<CheckCircle2 size={18} color={LUMO_COLORS.surface} />}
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
              accessibilityLabel="LUMO Band v2"
              style={{ width: 68, height: 68, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: LUMO_COLORS.border }}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="h2">LUMO Band v2</AppText>
              <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
                MAC {scanned.ble_mac}
              </AppText>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            {([1, 2] as const).map((s) => (
              <Pressable key={s} accessibilityRole="button" onPress={() => setSlotIndex(s)} style={[pill(slotIndex === s), { flex: 1 }]}>
                <AppText variant="caption" color={slotIndex === s ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                  Khe Band {s}
                </AppText>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["wrist_band", "chest_pendant"] as const).map((wm) => (
              <Pressable key={wm} accessibilityRole="button" onPress={() => setWearMode(wm)} style={[pill(wearMode === wm), { flex: 1 }]}>
                <AppText variant="caption" color={wearMode === wm ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                  {wm === "wrist_band" ? "Vòng cổ tay" : "Dây chuyền đeo cổ"}
                </AppText>
              </Pressable>
            ))}
          </View>

          {elders.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              <Pressable accessibilityRole="button" onPress={() => setElderId(null)} style={pill(elderId === null)}>
                <AppText variant="caption" color={elderId === null ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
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
                    style={[pill(selected), taken ? { opacity: 0.45 } : null]}
                  >
                    <AppText variant="caption" color={selected ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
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
            icon={<Watch size={18} color={LUMO_COLORS.surface} />}
            onPress={() => void onConfirmBand()}
          >
            {hasHub ? `Xác nhận ghép vào khe ${slotIndex}` : "Cần ghép LUMO Hub trước"}
          </TouchButton>
        </View>
      )}
    </SurfaceCard>
  );
}
