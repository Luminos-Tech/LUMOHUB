"use client";

import React, { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronDown, QrCode } from "lucide-react";
import clsx from "clsx";
import {
  BandPairRequestSchema,
  HubClaimRequestSchema,
  parseInviteQrPayload,
  parseBandQrPayload,
  parseHubQrPayload,
  type WearMode,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useFamilyStore } from "@/stores/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { NearFieldBandBanner } from "@/features/devices/NearFieldBandBanner";
import { PairingStatusBanner } from "@/app/(family)/quet-ma/_components/PairingStatusBanner";
import { ManualPairCard } from "@/app/(family)/quet-ma/_components/ManualPairCard";
import { QrCameraScanner } from "@/app/(family)/quet-ma/_components/QrCameraScanner";
import { ScannedPairConfirmCard, type ScannedPayload } from "@/app/(family)/quet-ma/_components/ScannedPairConfirmCard";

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
  const [mobileMode, setMobileMode] = useState<"camera" | "manual">("camera");
  const [guideTab, setGuideTab] = useState<"hub" | "band">("hub");
  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [elderId, setElderId] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const bands = useMemo(() => overview?.bands ?? [], [overview?.bands]);
  const slotKey = bands.map((b) => b.slot_index).sort().join(",");
  const occupiedSlots = useMemo(() => slotKey ? slotKey.split(",").map(Number) : [], [slotKey]);
  const assignedElderIds = useMemo(
    () => new Set(bands.map((b) => b.elder_profile_id).filter((id): id is number => id != null)),
    [bands]
  );

  const refreshHardware = useCallback(async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  }, [refreshElders, refreshOverview]);

  const handleDetected = useCallback(
    (raw: string) => {
      setErrorMsg(null);
      setScanError(null);
      const invite = parseInviteQrPayload(raw);
      if (invite) {
        if (!window.confirm("Tham gia ngôi nhà bằng mã mời vừa quét?")) return;
        void apiClient.joinHousehold({ invite_code: invite }).then((joined) => bootstrap(joined.id)).then(() => {
          router.replace("/binh-an");
        }).catch((error) => {
          setScanError(error instanceof ApiError ? error.message : "Chưa thể dùng mã mời này.");
        });
        return;
      }
      const hubData = parseHubQrPayload(raw);
      if (hubData) {
        if (activeHouseholdId === null) {
          setScanError("Hãy quét mã mời gia đình hoặc tạo ngôi nhà tại Bình An trước khi ghép Hub.");
          return;
        }
        setScanned({ kind: "hub", ...hubData, raw });
        return;
      }
      const mac = parseBandQrPayload(raw);
      if (mac) {
        if (activeHouseholdId === null) {
          setScanError("Hãy quét mã mời gia đình hoặc tạo ngôi nhà tại Bình An trước khi ghép Band.");
          return;
        }
        setSlotIndex(occupiedSlots.includes(1) && !occupiedSlots.includes(2) ? 2 : 1);
        setScanned({ kind: "band", ble_mac: mac, raw });
        return;
      }
      setScanError("Mã QR chưa đúng định dạng của LUMO Hub hoặc LUMO Band.");
    },
    [activeHouseholdId, bootstrap, occupiedSlots, router]
  );

  const handleConfirmHub = async () => {
    if (!activeHouseholdId || scanned?.kind !== "hub") return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const payload = HubClaimRequestSchema.parse({ household_id: activeHouseholdId, serial_code: scanned.serial_code, claim_pin: scanned.claim_pin });
      await apiClient.claimHub(payload);
      await refreshHardware();
      setScanned(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa ghép được Hub.");
    } finally {
      setBusy(false);
    }
  };

  const handlePairBand = async (rawMac: string): Promise<boolean> => {
    const hubId = overview?.hub?.id ?? null;
    if (!hubId) {
      setErrorMsg("Hãy ghép nối LUMO Hub trước khi thêm LUMO Band.");
      return false;
    }
    const cleanMac = parseBandQrPayload(rawMac) ?? rawMac.trim().toUpperCase();
    const parsed = BandPairRequestSchema.safeParse({
      slot_index: slotIndex,
      ble_mac: cleanMac,
      wear_mode: wearMode,
      elder_profile_id: elderId ? Number(elderId) : null,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Mã LUMO Band chưa hợp lệ.");
      return false;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      await refreshHardware();
      setScanned(null);
      setElderId("");
      return true;
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể ghép LUMO Band.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loadingBootstrap) return <SkeletonList rows={3} />;
  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  const hub = overview?.hub ?? null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {activeHouseholdId === null ? (
        <div className="lumo-group p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <QrCode aria-hidden="true" className="h-5 w-5 text-accent shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">Chưa có ngôi nhà</p>
              <p className="text-xs sm:text-sm text-ink-secondary">Quét mã mời gia đình bên dưới hoặc tạo nhà mới tại Bình An.</p>
            </div>
          </div>
          <button type="button" onClick={() => router.push("/binh-an")} className="min-h-[44px] rounded-btn bg-accent px-3.5 text-xs font-bold text-on-accent shrink-0">
            Về Bình An
          </button>
        </div>
      ) : (
        <PairingStatusBanner hasHub={Boolean(hub)} bandsCount={bands.length} />
      )}

      {hub ? (
        <NearFieldBandBanner hubId={hub.id} occupiedSlots={occupiedSlots} onPaired={refreshHardware} onError={setErrorMsg} />
      ) : null}

      {errorMsg ? (
        <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2 text-sm font-semibold text-danger-ink">
          {errorMsg}
        </p>
      ) : null}

      {!scanned ? (
        <div role="tablist" aria-label="Chọn cách ghép nối trên điện thoại" className="lg:hidden grid grid-cols-2 gap-1.5 rounded-subcard bg-bg-muted p-1">
          {(["camera", "manual"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mobileMode === m}
              onClick={() => setMobileMode(m)}
              className={clsx(
                "min-h-[40px] rounded-btn px-3 text-xs font-bold transition-colors",
                mobileMode === m ? "bg-surface text-accent-ink shadow-lumo-card" : "text-ink-secondary"
              )}
            >
              {m === "camera" ? "Quét QR camera" : "Nhập mã thủ công"}
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className={clsx("min-w-0 space-y-4 lg:col-span-7", !scanned && mobileMode === "manual" && "hidden lg:block")}>
          <section className="lumo-group p-4 sm:p-5 space-y-3.5 min-w-0">
            {scanned ? (
              <ScannedPairConfirmCard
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
                  <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger-ink">
                    {scanError}
                  </p>
                ) : null}
              </>
            )}
          </section>
        </div>

        <div className={clsx("min-w-0 flex flex-col-reverse lg:flex-col gap-4 lg:col-span-5", !scanned && mobileMode === "camera" && "hidden lg:flex")}>
          <details className="lumo-group p-4 sm:p-5 group min-w-0">
            <summary className="flex items-center justify-between gap-2 text-sm font-bold text-ink list-none cursor-pointer">
              <span>Xem vị trí tem QR &amp; mẹo ghép</span>
              <ChevronDown aria-hidden="true" className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180 shrink-0" />
            </summary>
            <div className="mt-3 pt-3 border-t border-border space-y-3">
              <div className="inline-flex gap-1 rounded-btn bg-bg-muted p-0.5">
                {(["hub", "band"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setGuideTab(t)}
                    className={clsx(
                      "min-h-[30px] rounded-btn px-2.5 text-xs font-bold transition-colors",
                      guideTab === t ? "bg-surface text-accent-ink shadow-lumo-card" : "text-ink-secondary"
                    )}
                  >
                    {t === "hub" ? "LUMO Hub" : "LUMO Band"}
                  </button>
                ))}
              </div>
              <Image
                src={guideTab === "hub" ? "/images/products/setup-qr-pairing.webp" : "/images/products/band-wrist.webp"}
                alt={guideTab === "hub" ? "Minh họa vị trí tem QR trên mặt đáy LUMO Hub" : "Thiết bị đeo LUMO Band"}
                width={480}
                height={260}
                className="h-36 w-full rounded-subcard bg-bg-muted object-cover"
              />
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                {guideTab === "hub"
                  ? "Tem QR dán ở mặt đáy đế cao su LUMO Hub."
                  : "Tem ở mặt sau hộp, hoặc nhấn 3 lần nút Hub rồi đặt Band cách < 20cm."}
              </p>
            </div>
          </details>

          {activeHouseholdId !== null ? (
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
              onError={setErrorMsg}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
