import { ApiError, createFamilyApiClient } from "@lumohub/family-shared";
import { getApiV2BaseUrl } from "@/lib/env";
import { secureStoreTokenAdapter } from "@/lib/secure-storage";

export { ApiError };

export const apiClient = createFamilyApiClient({
  baseUrl: getApiV2BaseUrl(),
  authMode: "bearer",
  tokenStorage: secureStoreTokenAdapter,
});

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  apiClient.setUnauthorizedHandler(fn);
}
