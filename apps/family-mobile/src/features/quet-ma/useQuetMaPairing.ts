import { useState } from "react";
import {
  BandPairRequestSchema,
  HubClaimRequestSchema,
  parseBandQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { ApiError, apiClient } from "@/lib/api-client";

interface UseQuetMaPairingOptions {
  activeHouseholdId: number | null;
  hubId: number | null;
  slotIndex: 1 | 2;
  wearMode: WearMode;
  elderId: number | null;
  refreshHardware: () => Promise<void>;
  onResetScan: () => void;
  onBandPaired: () => void;
}

export function useQuetMaPairing({
  activeHouseholdId,
  hubId,
  slotIndex,
  wearMode,
  elderId,
  refreshHardware,
  onResetScan,
  onBandPaired,
}: UseQuetMaPairingOptions) {
  const [busy, setBusy] = useState(false);
  const [bleSerial, setBleSerial] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const claimHubPayload = async (serial: string, pin: string): Promise<boolean> => {
    if (!activeHouseholdId) return false;
    const parsed = HubClaimRequestSchema.safeParse({
      household_id: activeHouseholdId,
      serial_code: serial,
      claim_pin: pin,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Serial hoặc mã PIN 8 ký tự chưa hợp lệ." });
      return false;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.claimHub(parsed.data);
      await refreshHardware();
      setBleSerial(parsed.data.serial_code);
      onResetScan();
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Hub (${parsed.data.serial_code}). Bạn có thể cài Wi-Fi nếu cần.` });
      return true;
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa ghép được LUMO Hub." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handlePairBand = async (rawMac: string): Promise<boolean> => {
    if (!hubId) {
      setFeedback({ type: "err", msg: "Cần ghép LUMO Hub trước khi thêm Band." });
      return false;
    }
    const cleanMac = parseBandQrPayload(rawMac) ?? rawMac.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: cleanMac,
      wear_mode: wearMode,
      elder_profile_id: elderId,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mã Band chưa hợp lệ." });
      return false;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      await refreshHardware();
      setBleSerial("");
      onResetScan();
      onBandPaired();
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Band vào vị trí ${slotIndex}.` });
      return true;
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa ghép được Band." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    bleSerial,
    feedback,
    setFeedback,
    claimHubPayload,
    handlePairBand,
  };
}