"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

let activeScrollLocks = 0;
let prevBodyOverflow = "";

function acquireBodyScrollLock() {
  if (typeof document === "undefined") return;
  if (activeScrollLocks === 0) {
    prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  activeScrollLocks += 1;
}

function releaseBodyScrollLock() {
  if (typeof document === "undefined" || activeScrollLocks === 0) return;
  activeScrollLocks -= 1;
  if (activeScrollLocks === 0) {
    document.body.style.overflow = prevBodyOverflow;
  }
}

export function ModalPortal({
  lockScroll,
  children,
}: {
  lockScroll: boolean;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !lockScroll) return;
    acquireBodyScrollLock();
    return () => releaseBodyScrollLock();
  }, [mounted, lockScroll]);

  if (!mounted) return null;
  return createPortal(children, document.body);
}
