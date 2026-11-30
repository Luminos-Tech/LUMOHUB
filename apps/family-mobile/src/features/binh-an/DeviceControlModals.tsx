import React, { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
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

  const sheetTitle =
    activeSheet === "hub" ? "Cài đặt loa LUMO Hub" : `Vòng đeo LUMO Band (${bands.length}/2)`;

  return (
    <>
      <Modal
        visible={activeSheet !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setActiveSheet(null)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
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

          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36 }}>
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
                  setScannerMode("hub");
                }}
                onOpenBleProvision={(serial) => {
                  setReturnSheet("hub");
                  setActiveSheet(null);
                  setBleDefaultSerial(serial || hub?.serial_code || "");
                  setBleVisible(true);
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
                  setScannerMode("band");
                }}
              />
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <QrScannerModal
        visible={scannerMode !== null}
        mode={scannerMode ?? "hub"}
        onClose={() => {
          setScannerMode(null);
          if (returnSheet) setActiveSheet(returnSheet);
          setReturnSheet(null);
        }}
        onScannedHub={(data) => setScannedHub(data)}
        onScannedBand={(mac) => setScannedBandMac(mac)}
      />

      <BleProvisionModal
        visible={bleVisible}
        defaultSerial={bleDefaultSerial}
        onClose={() => {
          setBleVisible(false);
          if (returnSheet) setActiveSheet(returnSheet);
          setReturnSheet(null);
        }}
      />
    </>
  );
}
