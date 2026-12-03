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
  isHubHeartbeatStale,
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
import { PairingStatusBanner } from "@/app/(family)/quet-ma/_components/PairingStatusBanner";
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
  const [mobileMode, setMobileMode] = useState<"camera" | "manual">("camera");
  const [guideTab, setGuideTab] = useState<"hub" | "band">("hub");
  const [slotIndex, setSlotIndex] = useState<1 | 2>(1);
  const [wearMode, setWearMode] = useState<WearMode>("wrist_band");
  const [elderId, setElderId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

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
      setFeedback(null);
      setScanError(null);
      const invite = parseInviteQrPayload(raw);
      if (invite) {
        if (!window.confirm("Tham gia ngôi nhà bằng mã mời vừa quét?")) return;
        void apiClient.joinHousehold({ invite_code: invite }).then(bootstrap).catch((error) => {
          setScanError(error instanceof ApiError ? error.message : "Chưa thể dùng mã mời này.");
        });
        return;
      }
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
      setScanError("Mã QR chưa đúng định dạng của LUMO Hub hoặc LUMO Band.");
    },
    [bootstrap, occupiedSlots]
  );

  const handleConfirmHub = async () => {
    if (!activeHouseholdId || scanned?.kind !== "hub") return;
    setBusy(true);
    setFeedback(null);
    try {
      const payload = HubClaimRequestSchema.parse({ household_id: activeHouseholdId, serial_code: scanned.serial_code, claim_pin: scanned.claim_pin });
      await apiClient.claimHub(payload);
      await refreshHardware();
      setScanned(null);
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Hub ${scanned.serial_code} vào ngôi nhà.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa ghép được Hub." });
    } finally {
      setBusy(false);
    }
  };

  const handlePairBand = async (rawMac: string): Promise<boolean> => {
    const hubId = overview?.hub?.id ?? null;
    if (!hubId) {
      setFeedback({ type: "err", msg: "Hãy ghép nối LUMO Hub trước khi thêm LUMO Band." });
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
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Mã LUMO Band chưa hợp lệ." });
      return false;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.pairBand(hubId, parsed.data);
      await refreshHardware();
      setScanned(null);
      setElderId("");
      setFeedback({ type: "ok", msg: `Đã ghép LUMO Band vào vị trí Band ${slotIndex}.` });
      return true;
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể ghép LUMO Band." });
      return false;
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
          title="Chưa có ngôi nhà"
          description="Tạo nhà hoặc nhập mã mời tại mục Bình An."
          ctaLabel="Về Bình An"
          onAction={() => router.push("/binh-an")}
        />
      </div>
    );
  }

  const hub = overview?.hub ?? null;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at));

  return (
    <div className="space-y-4">
      <PairingStatusBanner hasHub={Boolean(hub)} hubOnline={hubOnline} bandsCount={bands.length} />

      {hub ? (
        <NearFieldBandBanner hubId={hub.id} occupiedSlots={occupiedSlots} onPaired={refreshHardware} onFeedback={setFeedback} />
      ) : null}

      {feedback ? (
        <p role="status" className={feedback.type === "ok" ? "text-sm font-semibold text-safe-ink" : "text-sm font-semibold text-danger-ink"}>
          {feedback.msg}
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
          <section className="space-y-3.5 min-w-0">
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
                  <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger-ink">
                    {scanError}
                  </p>
                ) : null}
              </>
            )}
          </section>
        </div>

        <div className={clsx("min-w-0 flex flex-col-reverse lg:flex-col gap-4 lg:col-span-5 lg:border-l lg:border-border lg:pl-6", !scanned && mobileMode === "camera" && "hidden lg:flex")}>
          <details className="pt-4 border-t border-border lg:pt-0 lg:border-t-0 group min-w-0">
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
