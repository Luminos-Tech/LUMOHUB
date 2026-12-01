import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { LUMO_RADIUS, type WearMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface ManualPairFallbackCardProps {
  hasHub: boolean;
  slotIndex: 1 | 2;
  setSlotIndex: (slot: 1 | 2) => void;
  wearMode: WearMode;
  setWearMode: (mode: WearMode) => void;
  busy: boolean;
  onSubmitHub: (serial: string, pin: string) => Promise<boolean>;
  onSubmitBand: (rawMac: string) => Promise<boolean>;
}

export function ManualPairFallbackCard({
  hasHub,
  slotIndex,
  setSlotIndex,
  wearMode,
  setWearMode,
  busy,
  onSubmitHub,
  onSubmitBand,
}: ManualPairFallbackCardProps) {
  const { colors } = useLumoTheme();
  const [manualTab, setManualTab] = useState<"hub" | "band">("hub");
  const [serial, setSerial] = useState("");
  const [claimPin, setClaimPin] = useState("");
  const [macInput, setMacInput] = useState("");

  const handleHubPress = async () => {
    const ok = await onSubmitHub(serial.trim(), claimPin.trim().toUpperCase());
    if (ok) {
      setSerial("");
      setClaimPin("");
    }
  };

  const handleBandPress = async () => {
    const ok = await onSubmitBand(macInput.trim());
    if (ok) setMacInput("");
  };

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <AppText variant="h2">Nhập mã thiết bị thủ công</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          Dùng khi tem QR bị mờ hoặc khó quét bằng camera.
        </AppText>
      </View>

      <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.subcard, padding: 4, gap: 4 }}>
        {(["hub", "band"] as const).map((tab) => {
          const active = manualTab === tab;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setManualTab(tab)}
              style={{
                flex: 1,
                minHeight: 42,
                borderRadius: LUMO_RADIUS.button,
                backgroundColor: active ? colors.surface : "transparent",
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 8,
              }}
            >
              <AppText variant="label" numberOfLines={1} color={active ? colors.accentInk : colors.textSecondary}>
                {tab === "hub" ? "LUMO Hub" : "LUMO Band"}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {manualTab === "hub" ? (
        <View style={{ gap: 10 }}>
          <AppTextInput
            label="Mã Serial (dưới đáy Hub)"
            value={serial}
            onChangeText={setSerial}
            autoCapitalize="characters"
            placeholder="Ví dụ: LUMO-HUB-0001"
          />
          <AppTextInput
            label="Mã PIN ghép nối (8 ký tự)"
            value={claimPin}
            onChangeText={(t) => setClaimPin(t.toUpperCase())}
            autoCapitalize="characters"
            maxLength={8}
            placeholder="Ví dụ: 7X9P2M4Q"
          />
          <TouchButton fullWidth loading={busy} onPress={() => void handleHubPress()}>
            Ghép nối LUMO Hub
          </TouchButton>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {([1, 2] as const).map((s) => {
              const active = slotIndex === s;
              return (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  onPress={() => setSlotIndex(s)}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    borderRadius: LUMO_RADIUS.button,
                    borderWidth: 1,
                    borderColor: active ? colors.accent : colors.border,
                    backgroundColor: active ? colors.accentSoft : colors.surface,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary}>
                    Band {s}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["wrist_band", "chest_pendant"] as const).map((wm) => {
              const active = wearMode === wm;
              return (
                <Pressable
                  key={wm}
                  accessibilityRole="button"
                  onPress={() => setWearMode(wm)}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    borderRadius: LUMO_RADIUS.button,
                    borderWidth: 1,
                    borderColor: active ? colors.accent : colors.border,
                    backgroundColor: active ? colors.accentSoft : colors.surface,
                    alignItems: "center",
                    justifyContent: "center",
                    paddingHorizontal: 6,
                  }}
                >
                  <AppText variant="caption" numberOfLines={1} color={active ? colors.accentInk : colors.textSecondary}>
                    {wm === "wrist_band" ? "Band đeo tay" : "Band đeo cổ"}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <AppTextInput
            label="Mã trên tem hộp LUMO Band"
            value={macInput}
            onChangeText={setMacInput}
            autoCapitalize="characters"
            placeholder="Ví dụ: AA:BB:CC:11:22:33"
          />

          <TouchButton fullWidth disabled={!hasHub} loading={busy} onPress={() => void handleBandPress()}>
            {hasHub ? `Ghép LUMO Band vào vị trí ${slotIndex}` : "Cần ghép LUMO Hub trước"}
          </TouchButton>
        </View>
      )}
    </SurfaceCard>
  );
}
