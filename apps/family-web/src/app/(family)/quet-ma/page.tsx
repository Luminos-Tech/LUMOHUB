"use client";

import React, { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, QrCode } from "lucide-react";
import {
  BandPairRequestSchema,
  parseBandQrPayload,
  parseHubQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { NearFieldBandBanner } from "@/app/(family)/thiet-bi/_components/NearFieldBandBanner";
import { ManualPairCard } from "@/app/(family)/quet-ma/_components/ManualPairCard";
import { QrCameraScanner } from "@/app/(family)/quet-ma/_components/QrCameraScanner";
import { ScannedConfirmCard, type ScannedPayload } from "@/app/(family)/quet-ma/_components/ScannedConfirmCard";

export default function QuetMaPage() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);
  const refreshElders = useFamilyStore((s) => s.refreshElders);

  const [scanned, setScanned] = useState<ScannedPayload | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [elderId, setElderId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const bands = useMemo(() => overview?.bands ?? [], [overview?.bands]);
  const occupiedSlots = useMemo(() => bands.map((b) => b.slot_index), [bands]);
  const assignedElderIds = useMemo(
    () => new Set(bands.map((b) => b.elder_profile_id).filter((id): id is number => id != null)),
    [bands]
  );

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

  const handleDetected = useCallback(
    (raw: string) => {
      setFeedback(null);
      setScanError(null);
      const hubData = parseHubQrPayload(raw);
      if (hubData) {
        setScanned({ kind: "hub", ...hubData, raw });
        return;
      }
      const mac = parseBandQrPayload(raw);
      if (mac) {
        setSlotIndex(occupiedSlots.includes(1) && !occupiedSlots.includes(2) ? 2 : 1);
        setScanned({ kind: "band", ble_mac: mac, raw });
        return;
      }
      setScanError("Mã QR không đúng định dạng LUMO2 (Hub) hoặc LUMOBAND (Band).");
    },
    [occupiedSlots]
  );

  const handleConfirmHub = async () => {
    if (!activeHouseholdId || scanned?.kind !== "hub") return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.claimHub({ household_id: activeHouseholdId, serial_code: scanned.serial_code, claim_pin: scanned.claim_pin });
      await refreshHardware();
      setScanned(null);
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Hub ${scanned.serial_code} vào ngôi nhà.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa ghép được Hub." });
    } finally {
      setBusy(false);
    }
  };

  const handlePairBand = async (rawMac: string) => {
    const hubId = overview?.hub?.id ?? null;
    if (!hubId) {
      setFeedback({ type: "err", msg: "Hãy ghép nối LUMO Hub trước khi thêm vòng đeo Band." });
      return;
    }
    const cleanMac = parseBandQrPayload(rawMac) ?? rawMac.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: cleanMac,
      wear_mode: wearMode,
      elder_profile_id: elderId ? Number(elderId) : null,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mã MAC Band chưa hợp lệ." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      await refreshHardware();
      setScanned(null);
      setElderId("");
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Band v2 vào khe ${slotIndex}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể ghép vòng đeo." });
    } finally {
      setBusy(false);
    }
  };

  if (loadingBootstrap) return <SkeletonList rows={3} />;
  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }
  if (activeHouseholdId === null) {
    return (
      <div className="max-w-3xl mx-auto">
        <EmptyStateCard
          icon={<QrCode className="h-6 w-6" />}
          title="Cần có ngôi nhà trước khi ghép thiết bị"
          description="Hãy tạo ngôi nhà hoặc nhập mã mời gia đình ở mục Bình An trước."
          ctaLabel="Về mục Bình An"
          onAction={() => router.push("/binh-an")}
        />
      </div>
    );
  }

  const hub = overview?.hub ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-[22px] font-bold text-ink leading-snug text-balance">
            Quét mã ghép thiết bị
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Tự động nhận diện tem QR của LUMO Hub v2 (LUMO2) và LUMO Band v2 (LUMOBAND).
          </p>
        </div>
        <Link
          href="/binh-an"
          className="lumo-pressable min-h-[38px] inline-flex items-center gap-1.5 rounded-btn border border-border bg-surface px-3 text-xs sm:text-sm font-semibold text-ink hover:bg-bg-muted whitespace-nowrap shrink-0"
        >
          <span>Về Bình An</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </div>

      {hub ? (
        <NearFieldBandBanner hubId={hub.id} occupiedSlots={occupiedSlots} onPaired={refreshHardware} onFeedback={setFeedback} />
      ) : null}

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe" : "text-sm font-semibold text-danger"}>
          {feedback.msg}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <section className="lumo-card p-4 sm:p-5 space-y-3.5 min-w-0">
            {scanned ? (
              <ScannedConfirmCard
                scanned={scanned}
                hasHub={Boolean(hub)}
                elders={elders}
                assignedElderIds={assignedElderIds}
                slotIndex={slotIndex}
                setSlotIndex={setSlotIndex}
                wearMode={wearMode}
                setWearMode={setWearMode}
                elderId={elderId}
                setElderId={setElderId}
                busy={busy}
                onRescan={() => setScanned(null)}
                onConfirmHub={() => void handleConfirmHub()}
                onConfirmBand={(mac) => void handlePairBand(mac)}
              />
            ) : (
              <>
                <QrCameraScanner paused={scanned !== null} onDetected={handleDetected} />
                {scanError ? (
                  <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger">
                    {scanError}
                  </p>
                ) : null}
              </>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-5">
          <section className="lumo-card p-4 sm:p-5 space-y-2.5 min-w-0">
            <Image
              src="/images/products/setup-qr-pairing.webp"
              alt="Minh họa vị trí tem QR trên mặt đáy LUMO Hub v2"
              width={480}
              height={260}
              className="h-36 w-full rounded-subcard border border-border bg-surface-elevated object-cover"
            />
            <h2 className="text-[15px] sm:text-base font-bold text-ink">Tìm tem QR ở đâu?</h2>
            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              Tem <span className="font-mono text-ink">LUMO2:SERIAL:PIN</span> nằm ở mặt đáy đế cao su LUMO Hub. Tem{" "}
              <span className="font-mono text-ink">LUMOBAND:MAC</span> in ở mặt sau hộp vòng đeo.
            </p>
          </section>

          <ManualPairCard
            householdId={activeHouseholdId}
            hasHub={Boolean(hub)}
            slotIndex={slotIndex}
            setSlotIndex={setSlotIndex}
            wearMode={wearMode}
            setWearMode={setWearMode}
            busy={busy}
            onHubClaimed={refreshHardware}
            onPairBand={handlePairBand}
            onFeedback={setFeedback}
          />
        </div>
      </div>
    </div>
  );
}
