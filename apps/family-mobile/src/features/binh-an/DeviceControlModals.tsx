import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { type BandOverview, type ElderRead, type HubOverview } from "@lumohub/family-shared";
import { BleProvisionModal } from "@/components/ble/BleProvisionModal";
import { type QrScanMode, QrScannerModal } from "@/components/scanner/QrScannerModal";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { BandManagerCard } from "@/features/thiet-bi/BandManagerCard";
import { HubDeviceCard } from "@/features/thiet-bi/HubDeviceCard";

export type BinhAnDeviceSheet = "hub" | "band" | null;

interface DeviceControlModalsProps {
  activeSheet: BinhAnDeviceSheet;
  setActiveSheet: (sheet: BinhAnDeviceSheet) => void;
  householdId: number | null;
  timezone: string;
  hub: HubOverview | null;
  bands: BandOverview[];
  elders: ElderRead[];
  onChanged: () => Promise<void>;
}

export function DeviceControlModals({
  activeSheet,
  setActiveSheet,
  householdId,
  timezone,
  hub,
  bands,
  elders,
  onChanged,
}: DeviceControlModalsProps) {
  const { colors } = useLumoTheme();
  const [returnSheet, setReturnSheet] = useState<BinhAnDeviceSheet>(null);
  const [scannerMode, setScannerMode] = useState<QrScanMode | null>(null);
  const [bleVisible, setBleVisible] = useState(false);
  const [bleDefaultSerial, setBleDefaultSerial] = useState("");
  const [scannedHub, setScannedHub] = useState<{ serial_code: string; claim_pin: string } | null>(
    null
  );
  const [scannedBandMac, setScannedBandMac] = useState<string | undefined>(undefined);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const scheduleAfterDismiss = (fn: () => void) => {
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(fn, 280);
  };

  const sheetTitle =
    activeSheet === "hub" ? "Cài đặt LUMO Hub" : `LUMO Band (${bands.length}/2)`;

  return (
    <>
      <Modal
        visible={activeSheet !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setActiveSheet(null)}
      >
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 18,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
              backgroundColor: colors.surface,
            }}
          >
            <AppText variant="h2">{sheetTitle}</AppText>
            <TouchButton
              variant="ghost"
              accessibilityLabel="Đóng cài đặt thiết bị"
              icon={<X size={18} color={colors.text} />}
              onPress={() => setActiveSheet(null)}
            >
              Đóng
            </TouchButton>
          </View>

          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 36 }}>
              {householdId !== null && activeSheet === "hub" ? (
                <HubDeviceCard
                  householdId={householdId}
                  timezone={timezone}
                  hub={hub}
                  scannedSerial={scannedHub?.serial_code}
                  scannedPin={scannedHub?.claim_pin}
                  onChanged={onChanged}
                  onOpenHubScanner={() => {
                    setReturnSheet("hub");
                    setActiveSheet(null);
                    scheduleAfterDismiss(() => setScannerMode("hub"));
                  }}
                  onOpenBleProvision={(serial) => {
                    setReturnSheet("hub");
                    setActiveSheet(null);
                    setBleDefaultSerial(serial || hub?.serial_code || "");
                    scheduleAfterDismiss(() => setBleVisible(true));
                  }}
                />
              ) : null}

              {householdId !== null && activeSheet === "band" ? (
                <BandManagerCard
                  householdId={householdId}
                  hubId={hub?.id ?? null}
                  bands={bands}
                  elders={elders}
                  scannedMac={scannedBandMac}
                  showElders={false}
                  onChanged={onChanged}
                  onOpenBandScanner={() => {
                    setReturnSheet("band");
                    setActiveSheet(null);
                    scheduleAfterDismiss(() => setScannerMode("band"));
                  }}
                />
              ) : null}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      <QrScannerModal
        visible={scannerMode !== null}
        mode={scannerMode ?? "hub"}
        onClose={() => {
          const nextSheet = returnSheet;
          setScannerMode(null);
          setReturnSheet(null);
          if (nextSheet) scheduleAfterDismiss(() => setActiveSheet(nextSheet));
        }}
        onScannedHub={(data) => setScannedHub(data)}
        onScannedBand={(mac) => setScannedBandMac(mac)}
      />

      <BleProvisionModal
        visible={bleVisible}
        defaultSerial={bleDefaultSerial}
        onClose={() => {
          const nextSheet = returnSheet;
          setBleVisible(false);
          setReturnSheet(null);
          if (nextSheet) scheduleAfterDismiss(() => setActiveSheet(nextSheet));
        }}
      />
    </>
  );
}
