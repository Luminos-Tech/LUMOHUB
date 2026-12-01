import { ApiError, createFamilyApiClient } from "@lumohub/family-shared";
import { getApiConfigError, getApiV2BaseUrl } from "@/lib/env";
import { secureStoreTokenAdapter } from "@/lib/secure-storage";

export { ApiError };

export const apiClient = createFamilyApiClient({
  baseUrl: getApiConfigError() ? "https://invalid.invalid/api/v2" : getApiV2BaseUrl(),
  fetchImpl: (input, init) => {
    const configError = getApiConfigError();
    if (configError) return Promise.reject(new ApiError("API_CONFIG", configError, 0));
    return fetch(input, init);
  },
  authMode: "bearer",
  tokenStorage: secureStoreTokenAdapter,
});

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  apiClient.setUnauthorizedHandler(fn);
}
