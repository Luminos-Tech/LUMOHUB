"use client";

import React from "react";

export default function FamilyRouteTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="lumo-page-enter">{children}</div>;
}
