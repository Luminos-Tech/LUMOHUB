"use client";

import React, { Suspense, lazy, useEffect } from "react";
import { motion } from "motion/react";
import type { FamilyRoute } from "@/stores/ui-store";
import { SkeletonHero, SkeletonList } from "@/components/ui/Skeleton";
import { BinhAnView } from "@/app/(family)/_views/BinhAnView";

const preloadLoiNhan = () => import("@/app/(family)/_views/LoiNhanView");
const preloadQuetMa = () => import("@/app/(family)/_views/QuetMaView");
const preloadLichNhac = () => import("@/app/(family)/_views/LichNhacView");
const preloadGiaDinh = () => import("@/app/(family)/_views/GiaDinhView");
const preloadTaiKhoan = () => import("@/app/(family)/_views/TaiKhoanView");

const LoiNhanView = lazy(() => preloadLoiNhan().then((m) => ({ default: m.LoiNhanView })));
const QuetMaView = lazy(() => preloadQuetMa().then((m) => ({ default: m.QuetMaView })));
const LichNhacView = lazy(() => preloadLichNhac().then((m) => ({ default: m.LichNhacView })));
const GiaDinhView = lazy(() => preloadGiaDinh().then((m) => ({ default: m.GiaDinhView })));
const TaiKhoanView = lazy(() => preloadTaiKhoan().then((m) => ({ default: m.TaiKhoanView })));

const PAGE_EASE = [0.23, 1, 0.32, 1] as const;

export function FamilyTabHost({ route }: { route: FamilyRoute }) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void preloadLoiNhan();
      void preloadLichNhac();
      void preloadGiaDinh();
      void preloadTaiKhoan();
      void preloadQuetMa();
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <Suspense fallback={route === "/binh-an" ? <SkeletonHero /> : <SkeletonList rows={3} />}>
      <motion.div
        key={route}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: PAGE_EASE }}
      >
        {route === "/binh-an" && <BinhAnView />}
        {route === "/loi-nhan" && <LoiNhanView />}
        {route === "/quet-ma" && <QuetMaView />}
        {route === "/lich-nhac" && <LichNhacView />}
        {route === "/gia-dinh" && <GiaDinhView />}
        {route === "/tai-khoan" && <TaiKhoanView />}
      </motion.div>
    </Suspense>
  );
}
