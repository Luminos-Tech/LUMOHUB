import React from "react";
import { FamilyShell } from "@/components/layout/FamilyShell";

export default function FamilyGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <FamilyShell>{children}</FamilyShell>;
}
