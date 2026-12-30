"use client";

import { create } from "zustand";
import { hapticFeedback } from "@/lib/haptics";

export const FAMILY_ROUTES = [
  "/binh-an",
  "/loi-nhan",
  "/quet-ma",
  "/lich-nhac",
  "/gia-dinh",
  "/tai-khoan",
] as const;

export type FamilyRoute = (typeof FAMILY_ROUTES)[number];
export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastMessage {
  id: string;
  message: string;
  variant: ToastVariant;
}

const ROUTE_SET = new Set<string>(FAMILY_ROUTES);

export function normalizeFamilyRoute(pathname: string | null | undefined): FamilyRoute | null {
  if (!pathname) return null;
  for (const route of FAMILY_ROUTES) {
    if (pathname === route || pathname.startsWith(`${route}/`)) {
      return route;
    }
  }
  return ROUTE_SET.has(pathname) ? (pathname as FamilyRoute) : null;
}

let toastSeq = 0;

interface UiState {
  activeRoute: FamilyRoute | null;
  isNavCollapsed: boolean;
  openSheetCount: number;
  toasts: ToastMessage[];
  setActiveRoute: (route: FamilyRoute | null) => void;
  navigateFamily: (route: FamilyRoute) => void;
  setNavCollapsed: (collapsed: boolean) => void;
  incrementSheetCount: () => void;
  decrementSheetCount: () => void;
  pushToast: (message: string, variant?: ToastVariant) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeRoute: null,
  isNavCollapsed: false,
  openSheetCount: 0,
  toasts: [],

  setActiveRoute: (route) =>
    set((state) => (state.activeRoute === route ? state : { activeRoute: route, isNavCollapsed: false })),

  navigateFamily: (route) => {
    hapticFeedback.light();
    set((state) =>
      state.activeRoute === route && !state.isNavCollapsed
        ? state
        : { activeRoute: route, isNavCollapsed: false }
    );
    if (typeof window !== "undefined" && window.location.pathname !== route) {
      window.history.pushState(null, "", route);
    }
  },

  setNavCollapsed: (isNavCollapsed) =>
    set((state) => (state.isNavCollapsed === isNavCollapsed ? state : { isNavCollapsed })),

  incrementSheetCount: () =>
    set((state) => ({ openSheetCount: state.openSheetCount + 1 })),

  decrementSheetCount: () =>
    set((state) => ({ openSheetCount: Math.max(0, state.openSheetCount - 1) })),

  pushToast: (message, variant = "info") => {
    toastSeq += 1;
    const id = `toast-${Date.now()}-${toastSeq}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-2), { id, message, variant }],
    }));
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, 3200);
    }
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function pushToast(message: string, variant: ToastVariant = "info"): void {
  useUiStore.getState().pushToast(message, variant);
}

export function navigateFamily(route: FamilyRoute): void {
  useUiStore.getState().navigateFamily(route);
}
