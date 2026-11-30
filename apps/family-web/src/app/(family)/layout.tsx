import React from "react";
import { FamilyShell } from "@/components/layout/FamilyShell";

export const dynamic = "force-dynamic";

export default function FamilyGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <FamilyShell wsBaseUrl={process.env.NEXT_PUBLIC_WS_URL ?? ""}>
      {children}
    </FamilyShell>
  );
}
