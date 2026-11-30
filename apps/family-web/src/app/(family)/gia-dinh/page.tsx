"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, MoonStar, QrCode, Users } from "lucide-react";
import { useFamilyStore } from "@/store/family-store";
import { SkeletonList } from "@/components/ui/Skeleton";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsGroup";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { EldersSheetContent } from "@/app/(family)/thiet-bi/_components/EldersSheetContent";
import { QuietHoursSheetContent } from "@/app/(family)/thiet-bi/_components/QuietHoursSheetContent";
import { InviteShareSheetContent } from "@/app/(family)/thiet-bi/_components/InviteShareSheetContent";
import { WebPushCard } from "@/app/(family)/thiet-bi/_components/WebPushCard";
import { SafetyIncidentTimelineCard } from "@/app/(family)/gia-dinh/_components/SafetyIncidentTimelineCard";

type ActiveSheet = "elders" | "quiet" | "invite" | null;

const SHEET_META: Record<Exclude<ActiveSheet, null>, { title: string; subtitle: string }> = {
  elders: { title: "Hồ sơ Ba Mẹ", subtitle: "Số điện thoại gọi nhanh & gán người đeo Band" },
  invite: { title: "Thành viên & Mã mời", subtitle: "Tạo mã 6 số/QR hoặc tham gia ngôi nhà khác" },
  quiet: { title: "Giờ yên tĩnh & An toàn", subtitle: "Khung giờ nghỉ ngơi ban đêm & ngưỡng im lặng" },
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

  const eldersSubtitle = useMemo(
    () =>
      elders.length > 0
        ? elders.map((e) => (e.phone ? `${e.display_name} (${e.phone})` : e.display_name)).join(" · ")
        : "Chưa lưu tên và số điện thoại ba mẹ",
    [elders]
  );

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
          icon={<Users className="h-6 w-6" />}
          title="Chưa có ngôi nhà trong tài khoản"
          description="Hãy tạo ngôi nhà mới hoặc nhập mã mời gia đình tại mục Bình An trước."
          ctaLabel="Về mục Bình An"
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
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-[22px] font-bold text-ink leading-snug text-balance">
          Gia đình & Quy tắc nhà
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary">
          Quản lý hồ sơ ba mẹ, mời người thân, khung giờ yên tĩnh và nhật ký an toàn của{" "}
          {overview?.household.name ?? "ngôi nhà"}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <SettingsGroup title="Thành viên & Quy tắc ngôi nhà">
            <SettingsRow
              icon={<Users aria-hidden="true" className="h-4 w-4" />}
              title={`Hồ sơ Ba Mẹ (${elders.length})`}
              subtitle={eldersSubtitle}
              onClick={() => setActiveSheet("elders")}
            />
            <SettingsRow
              icon={<QrCode aria-hidden="true" className="h-4 w-4" />}
              title="Mời anh chị em & Tham gia nhà"
              subtitle="Tạo mã mời 6 số / QR hoặc nhập mã để vào nhà khác"
              onClick={() => setActiveSheet("invite")}
            />
            <SettingsRow
              icon={<MoonStar aria-hidden="true" className="h-4 w-4" />}
              title="Giờ yên tĩnh & Cảnh báo im lặng"
              subtitle="Tùy chỉnh giờ nghỉ ban đêm, ngưỡng im lặng & SĐT hàng xóm"
              onClick={() => setActiveSheet("quiet")}
            />
          </SettingsGroup>

          <SafetyIncidentTimelineCard incidents={incidents} timezone={tz} />
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-5">
          <section className="space-y-2">
            <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Thông báo trên trình duyệt
            </h2>
            <WebPushCard />
          </section>

          <section className="lumo-card p-4 sm:p-5 space-y-3">
            <Image
              src="/images/products/set-flatlay.webp"
              alt="Bộ thiết bị LUMO Hub v2 cùng vòng tay và mặt dây chuyền LUMO Band v2"
              width={480}
              height={240}
              className="h-32 w-full rounded-subcard border border-border bg-surface-elevated object-cover"
            />
            <div className="space-y-1">
              <h2 className="text-[15px] sm:text-base font-bold text-ink">Bộ thiết bị LUMO tại nhà</h2>
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                Pin dự phòng, trạng thái mạng và ghép nối Hub/Band được đặt ngay tại mục Bình An.
              </p>
            </div>
            <div className="divide-y divide-border border-t border-border pt-1">
              <Link
                href="/binh-an"
                className="min-h-[40px] flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-accent hover:underline"
              >
                <span>Xem pin & thiết bị ở Bình An</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              </Link>
              <Link
                href="/tai-khoan"
                className="min-h-[40px] flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-ink-secondary hover:text-ink"
              >
                <span>Tài khoản & phiên đăng nhập</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
              </Link>
            </div>
          </section>
        </div>
      </div>

      <SettingsSheet
        open={activeSheet !== null}
        title={activeSheet ? SHEET_META[activeSheet].title : ""}
        subtitle={activeSheet ? SHEET_META[activeSheet].subtitle : undefined}
        onClose={() => setActiveSheet(null)}
      >
        {activeSheet === "elders" ? (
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
