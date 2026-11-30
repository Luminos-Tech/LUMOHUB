import {
  ApiError,
  createCookieTokenAdapter,
  createFamilyApiClient,
} from "@lumohub/family-shared";

export { ApiError };

export const apiClient = createFamilyApiClient({
  baseUrl: "/api/v2",
  authMode: "cookie",
  tokenStorage: createCookieTokenAdapter(),
});

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  apiClient.setUnauthorizedHandler(fn);
}
