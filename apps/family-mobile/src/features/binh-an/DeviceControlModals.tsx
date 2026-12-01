import React, { useEffect, useRef, useState } from "react";
import { type BandOverview, type ElderRead, type HubOverview } from "@lumohub/family-shared";
import { BleProvisionModal } from "@/components/ble/BleProvisionModal";
import { type QrScanMode, QrScannerModal } from "@/components/scanner/QrScannerModal";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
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
  const [returnSheet, setReturnSheet] = useState<BinhAnDeviceSheet>(null);
  const [scannerMode, setScannerMode] = useState<QrScanMode | null>(null);
  const [bleVisible, setBleVisible] = useState(false);
  const [bleDefaultSerial, setBleDefaultSerial] = useState("");
  const [scannedHub, setScannedHub] = useState<{ serial_code: string; claim_pin: string } | null>(null);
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

  const sheetTitle = activeSheet === "hub" ? "LUMO Hub" : `LUMO Band (${bands.length}/2)`;
  const sheetSubtitle =
    activeSheet === "hub"
      ? "Pin dự phòng, âm lượng Hub & dải đèn Halo"
      : "Ghép Band đeo tay / đeo cổ và gán cho ba mẹ";

  return (
    <>
      <SettingsSheetModal
        visible={activeSheet !== null}
        title={sheetTitle}
        subtitle={sheetSubtitle}
        onClose={() => setActiveSheet(null)}
      >
        {householdId !== null && activeSheet === "hub" ? (
          <HubDeviceCard
            householdId={householdId}
            timezone={timezone}
            hub={hub}
            embedded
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
            embedded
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
      </SettingsSheetModal>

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
