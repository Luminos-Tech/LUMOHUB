"use client";

import {
  createFamilyStore,
  type FamilyState,
} from "@lumohub/family-shared";
import { useStore } from "zustand";
import { apiClient } from "@/lib/api-client";

export const familyStore = createFamilyStore(apiClient);

const identitySelector = (state: FamilyState): unknown => state;

export function useFamilyStore(): FamilyState;
export function useFamilyStore<T>(selector: (state: FamilyState) => T): T;
export function useFamilyStore(
  selector: (state: FamilyState) => unknown = identitySelector
): unknown {
  return useStore(familyStore, selector);
}
