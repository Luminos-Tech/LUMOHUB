"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { QrCode, Users } from "lucide-react";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { EldersSheetContent } from "@/app/(family)/thiet-bi/_components/EldersSheetContent";
import { QuietHoursSheetContent } from "@/app/(family)/thiet-bi/_components/QuietHoursSheetContent";
import { InviteShareSheetContent } from "@/app/(family)/thiet-bi/_components/InviteShareSheetContent";
import { WebPushCard } from "@/app/(family)/thiet-bi/_components/WebPushCard";
import { FamilyHeroSummary } from "@/app/(family)/gia-dinh/_components/FamilyHeroSummary";
import { EldersRosterCard } from "@/app/(family)/gia-dinh/_components/EldersRosterCard";
import { EmergencyContactsCard } from "@/app/(family)/gia-dinh/_components/EmergencyContactsCard";
import { SafetyIncidentTimelineCard } from "@/app/(family)/gia-dinh/_components/SafetyIncidentTimelineCard";

type ActiveSheet = "elders" | "quiet" | "invite" | null;

const SHEET_META: Record<Exclude<ActiveSheet, null>, { title: string; subtitle: string }> = {
  elders: { title: "Hồ sơ Ba Mẹ", subtitle: "Tên gọi, số điện thoại gọi nhanh & mức vận động" },
  invite: { title: "Thành viên & Mã mời", subtitle: "Tạo mã 6 số/QR hoặc tham gia ngôi nhà khác" },
  quiet: { title: "Quy tắc nhà & Hỗ trợ khẩn cấp", subtitle: "Giờ yên tĩnh ban đêm, địa chỉ nhà & hàng xóm" },
};

export default function GiaDinhPage() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const incidents = useFamilyStore((s) => s.incidents);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);
  const refreshElders = useFamilyStore((s) => s.refreshElders);

  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const currentHousehold = households.find((h) => h.id === activeHouseholdId);

  if (loadingBootstrap) return <SkeletonList rows={3} />;
  if (errorMessage && households.length === 0) {
    return <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />;
  }

  if (activeHouseholdId === null) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <EmptyStateCard
          icon={<Users className="h-6 w-6" />}
          title="Chưa có ngôi nhà"
          description="Tạo nhà hoặc nhập mã mời tại mục Bình An."
          ctaLabel="Về Bình An"
          onAction={() => router.push("/binh-an")}
        />
      </div>
    );
  }

  const refreshAll = async () => {
    await Promise.all([refreshOverview(), refreshElders()]);
  };

  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";

  return (
    <div className="space-y-4 sm:space-y-5">
      <FamilyHeroSummary
        householdName={overview?.household.name ?? currentHousehold?.name ?? "Ngôi nhà"}
        hub={overview?.hub ?? null}
        bandsCount={overview?.bands.length ?? 0}
        eldersCount={elders.length}
        timezone={tz}
        onOpenInvite={() => setActiveSheet("invite")}
      />

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <EldersRosterCard
            elders={elders}
            bands={overview?.bands ?? []}
            onManageElders={() => setActiveSheet("elders")}
          />
          <SafetyIncidentTimelineCard incidents={incidents} timezone={tz} />
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-5 lg:border-l lg:border-border lg:pl-6">
          <EmergencyContactsCard
            household={currentHousehold}
            onOpenRulesSheet={() => setActiveSheet("quiet")}
          />

          <section className="pt-4 border-t border-border space-y-3">
            <div className="flex items-start gap-2.5">
              <span className="h-9 w-9 rounded-full bg-plum-soft text-plum-ink flex items-center justify-center shrink-0">
                <QrCode aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-ink">Mời anh chị em</h2>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Tạo mã 6 số hoặc QR để mời người thân.
                </p>
              </div>
            </div>
            <TouchButton pill variant="secondary" size="sm" fullWidth onClick={() => setActiveSheet("invite")}>
              Mở mã mời &amp; Tham gia nhà
            </TouchButton>
          </section>

          <WebPushCard />
        </div>
      </div>

      <SettingsSheet
        open={activeSheet !== null}
        title={activeSheet ? SHEET_META[activeSheet].title : ""}
        subtitle={activeSheet ? SHEET_META[activeSheet].subtitle : undefined}
        onClose={() => setActiveSheet(null)}
      >
        {activeSheet === "elders" ? (
          <EldersSheetContent householdId={activeHouseholdId} elders={elders} onChanged={refreshAll} />
        ) : activeSheet === "quiet" ? (
          <QuietHoursSheetContent householdId={activeHouseholdId} onSaved={refreshOverview} />
        ) : activeSheet === "invite" ? (
          <InviteShareSheetContent householdId={activeHouseholdId} onChanged={bootstrap} />
        ) : null}
      </SettingsSheet>
    </div>
  );
}
