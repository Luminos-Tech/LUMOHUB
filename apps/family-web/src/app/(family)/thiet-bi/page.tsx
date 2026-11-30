"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Cpu, MoonStar, QrCode, Users, Watch } from "lucide-react";
import { isHubHeartbeatStale } from "@lumohub/family-shared";
import { useFamilyStore } from "@/store/family-store";
import { formatTimeHHMM } from "@/lib/format";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsGroup";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { HubDeviceCard } from "@/app/(family)/thiet-bi/_components/HubDeviceCard";
import { BandSheetContent } from "@/app/(family)/thiet-bi/_components/BandSheetContent";
import { EldersSheetContent } from "@/app/(family)/thiet-bi/_components/EldersSheetContent";
import { QuietHoursSheetContent } from "@/app/(family)/thiet-bi/_components/QuietHoursSheetContent";
import { InviteShareSheetContent } from "@/app/(family)/thiet-bi/_components/InviteShareSheetContent";
import { NearFieldBandBanner } from "@/app/(family)/thiet-bi/_components/NearFieldBandBanner";
import { WebPushCard } from "@/app/(family)/thiet-bi/_components/WebPushCard";

type ActiveSheet = "hub" | "band" | "elders" | "quiet" | "invite" | null;

const SHEET_META: Record<Exclude<ActiveSheet, null>, { title: string; subtitle: string }> = {
  hub: { title: "LUMO Hub v2", subtitle: "Âm lượng, đèn Halo, độ trễ hủy & ghép nối thiết bị" },
  band: { title: "LUMO Band v2", subtitle: "Vòng đeo tay hoặc mặt dây chuyền (tối đa 2 khe)" },
  elders: { title: "Hồ sơ Ba Mẹ", subtitle: "Số điện thoại gọi nhanh & gán người đeo Band" },
  quiet: { title: "Giờ yên tĩnh & An toàn", subtitle: "Khung giờ nghỉ ngơi ban đêm & ngưỡng im lặng" },
  invite: { title: "Thành viên & Mã mời", subtitle: "Tạo mã 6 số/QR hoặc tham gia ngôi nhà khác" },
};

export default function ThietBiPage() {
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

  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [bannerFeedback, setBannerFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const bands = useMemo(() => overview?.bands ?? [], [overview?.bands]);
  const occupiedSlots = useMemo(() => bands.map((b) => b.slot_index), [bands]);

  if (loadingBootstrap) {
    return <SkeletonList rows={3} />;
  }

  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  if (activeHouseholdId === null) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <EmptyStateCard
          icon={<Cpu className="h-6 w-6" />}
          title="Chưa có ngôi nhà để cài đặt thiết bị"
          description="Hãy tạo ngôi nhà mới hoặc nhập mã mời gia đình ở mục Bình An trước."
          ctaLabel="Về mục Bình An"
          onAction={() => router.push("/binh-an")}
        />
      </div>
    );
  }

  const refreshAll = async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  };

  const hub = overview?.hub ?? null;
  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";
  const hubOnline = hub ? hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at) : false;

  const hubSubtitle = hub
    ? `${hub.serial_code} · ${hub.connection_type === "lte_4g" ? "4G LTE" : "Wi-Fi"} · Pin ${hub.battery_pct ?? "--"}% · Nhịp ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
    : "Chưa ghép nối, chạm để nhập mã serial hoặc QR";

  const bandSubtitle =
    bands.length > 0
      ? bands.map((b) => `Khe ${b.slot_index}: ${b.elder_name} (${b.battery_pct ?? "--"}%)`).join(" · ")
      : hub
        ? "Chưa ghép vòng đeo nào (hỗ trợ tối đa 2 vòng)"
        : "Cần ghép LUMO Hub trước khi ghép vòng đeo";

  const eldersSubtitle =
    elders.length > 0
      ? elders.map((e) => (e.phone ? `${e.display_name} (${e.phone})` : e.display_name)).join(" · ")
      : "Chưa lưu tên và số điện thoại ba mẹ";

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-ink">Thiết bị & Ngôi nhà</h1>
        <p className="text-sm text-ink-secondary">
          Chạm vào từng mục để điều chỉnh LUMO Hub, vòng đeo Band v2 và cấu hình ngôi nhà {overview?.household.name ?? ""}.
        </p>
      </div>

      {hub ? (
        <NearFieldBandBanner
          hubId={hub.id}
          occupiedSlots={occupiedSlots}
          onPaired={refreshAll}
          onFeedback={setBannerFeedback}
        />
      ) : null}

      {bannerFeedback ? (
        <p role="status" className={bannerFeedback.type === "ok" ? "text-sm font-semibold text-safe" : "text-sm font-semibold text-danger"}>
          {bannerFeedback.msg}
        </p>
      ) : null}

      <SettingsGroup title="Thiết bị trong nhà">
        <SettingsRow
          icon={<Cpu aria-hidden="true" className="h-5 w-5" />}
          title="LUMO Hub v2"
          subtitle={hubSubtitle}
          badge={
            hub
              ? { tone: hubOnline ? "safe" : "offline", label: hubOnline ? "Trực tuyến" : "Ngoại tuyến" }
              : { tone: "offline", label: "Chưa ghép" }
          }
          onClick={() => setActiveSheet("hub")}
        />
        <SettingsRow
          icon={<Watch aria-hidden="true" className="h-5 w-5" />}
          title={`LUMO Band v2 (${bands.length}/2)`}
          subtitle={bandSubtitle}
          badge={
            bands.length > 0
              ? {
                  tone: bands.every((b) => b.is_ble_connected) ? "safe" : "warn",
                  label: bands.every((b) => b.is_ble_connected) ? "BLE tốt" : "Kiểm tra BLE",
                }
              : undefined
          }
          onClick={() => setActiveSheet("band")}
        />
      </SettingsGroup>

      <SettingsGroup title="Ngôi nhà & Gia đình">
        <SettingsRow
          icon={<Users aria-hidden="true" className="h-5 w-5" />}
          title={`Hồ sơ Ba Mẹ (${elders.length})`}
          subtitle={eldersSubtitle}
          onClick={() => setActiveSheet("elders")}
        />
        <SettingsRow
          icon={<MoonStar aria-hidden="true" className="h-5 w-5" />}
          title="Giờ yên tĩnh & Cảnh báo im lặng"
          subtitle="Tùy chỉnh giờ nghỉ ban đêm, ngưỡng im lặng & SĐT hàng xóm"
          onClick={() => setActiveSheet("quiet")}
        />
        <SettingsRow
          icon={<QrCode aria-hidden="true" className="h-5 w-5" />}
          title="Mời anh chị em & Tham gia nhà"
          subtitle="Tạo mã mời 6 số / QR hoặc nhập mã để vào nhà khác"
          onClick={() => setActiveSheet("invite")}
        />
      </SettingsGroup>

      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
          Thông báo trên trình duyệt
        </h2>
        <WebPushCard />
      </section>

      <SettingsSheet
        open={activeSheet !== null}
        title={activeSheet ? SHEET_META[activeSheet].title : ""}
        subtitle={activeSheet ? SHEET_META[activeSheet].subtitle : undefined}
        onClose={() => setActiveSheet(null)}
      >
        {activeSheet === "hub" ? (
          <HubDeviceCard
            householdId={activeHouseholdId}
            timezone={tz}
            hub={hub}
            embedded
            onChanged={refreshOverview}
          />
        ) : activeSheet === "band" ? (
          <BandSheetContent
            hubId={hub?.id ?? null}
            bands={bands}
            elders={elders}
            onChanged={refreshAll}
          />
        ) : activeSheet === "elders" ? (
          <EldersSheetContent
            householdId={activeHouseholdId}
            elders={elders}
            onChanged={refreshAll}
          />
        ) : activeSheet === "quiet" ? (
          <QuietHoursSheetContent
            householdId={activeHouseholdId}
            onSaved={refreshOverview}
          />
        ) : activeSheet === "invite" ? (
          <InviteShareSheetContent
            householdId={activeHouseholdId}
            onChanged={bootstrap}
          />
        ) : null}
      </SettingsSheet>
    </div>
  );
}
