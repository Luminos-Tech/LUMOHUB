"use client";

import {
  createFamilyStore,
  type FamilyState,
} from "@lumohub/family-shared";
import { useStore } from "zustand";
import { apiClient } from "@/lib/api-client";

export const familyStore = createFamilyStore(apiClient);

export function useFamilyStore(): FamilyState;
export function useFamilyStore<T>(selector: (state: FamilyState) => T): T;
export function useFamilyStore<T>(
  selector?: (state: FamilyState) => T
): FamilyState | T {
  const select = selector ?? ((state: FamilyState) => state as unknown as T);
  return useStore(familyStore, select);
}
