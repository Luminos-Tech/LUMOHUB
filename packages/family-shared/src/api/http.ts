import type { z } from "zod";
import { ErrorEnvelopeSchema, TokensResponseSchema } from "../schemas/auth.ts";
import type { AuthMode, TokenStorageAdapter } from "../adapters.ts";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;

  constructor(code: string, message: string, status: number, requestId?: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

export interface FamilyApiClientConfig {
  baseUrl: string;
  authMode: AuthMode;
  tokenStorage?: TokenStorageAdapter;
  fetchImpl?: typeof fetch;
  onUnauthorized?: () => void;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  skipAuthRefresh?: boolean;
  skipAuthHeader?: boolean;
}

function friendlyFallback(status: number): string {
  if (status === 401) return "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.";
  if (status === 403) return "Tài khoản của bạn chưa có quyền thực hiện thao tác này.";
  if (status === 404) return "Không tìm thấy thông tin được yêu cầu.";
  if (status === 429) return "Bạn thao tác hơi nhanh, vui lòng đợi một lát rồi thử lại.";
  if (status >= 500) return "Hệ thống đang bận nhẹ, vui lòng thử lại sau ít giây.";
  return "Không thể hoàn tất yêu cầu, vui lòng thử lại.";
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const raw = await res.json();
    const parsed = ErrorEnvelopeSchema.safeParse(raw);
    if (parsed.success) {
      return new ApiError(
        parsed.data.error.code,
        parsed.data.error.message,
        res.status,
        parsed.data.error.request_id
      );
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return new ApiError("REQUEST_FAILED", friendlyFallback(res.status), res.status);
}

export interface HttpRequester {
  readonly baseUrl: string;
  setUnauthorizedHandler: (fn: (() => void) | null) => void;
  requestJson: <T>(
    path: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    options?: RequestOptions
  ) => Promise<T>;
}

export function createHttpRequester(config: FamilyApiClientConfig): HttpRequester {
  const normalizedBase = config.baseUrl.replace(/\/+$/, "");
  const fetchFn: typeof fetch =
    config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  let refreshInFlight: Promise<"ok" | "unauthorized" | "network"> | null = null;
  let onUnauthorizedHandler: (() => void) | null = config.onUnauthorized ?? null;

  async function runRefresh(): Promise<"ok" | "unauthorized" | "network"> {
    try {
      if (config.authMode === "cookie") {
        const res = await fetchFn(`${normalizedBase}/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
          cache: "no-store",
        });
        if (res.ok) return "ok";
        return res.status === 401 || res.status === 403 ? "unauthorized" : "network";
      }

      const refreshToken = await config.tokenStorage?.getRefreshToken();
      if (!refreshToken) {
        await config.tokenStorage?.clearTokens();
        return "unauthorized";
      }

      const res = await fetchFn(`${normalizedBase}/auth/refresh`, {
        method: "POST",
        credentials: "omit",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          await config.tokenStorage?.clearTokens();
          return "unauthorized";
        }
        return "network";
      }

      const raw = await res.json();
      const parsed = TokensResponseSchema.safeParse(raw);
      if (!parsed.success) {
        await config.tokenStorage?.clearTokens();
        return "unauthorized";
      }
      await config.tokenStorage?.setTokens({
        accessToken: parsed.data.access_token,
        refreshToken: parsed.data.refresh_token ?? refreshToken,
      });
      return "ok";
    } catch {
      return "network";
    }
  }

  function singleFlightRefresh(): Promise<"ok" | "unauthorized" | "network"> {
    if (!refreshInFlight) {
      refreshInFlight = runRefresh().finally(() => {
        refreshInFlight = null;
      });
    }
    return refreshInFlight;
  }

  async function requestJson<T>(
    path: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    options: RequestOptions = {}
  ): Promise<T> {
    const exec = async (): Promise<Response> => {
      const headers: Record<string, string> = {};
      if (config.authMode === "bearer" && !options.skipAuthHeader) {
        const token = await config.tokenStorage?.getAccessToken();
        if (token) {
          headers["authorization"] = `Bearer ${token}`;
        }
      }
      let body: BodyInit | undefined;
      if (options.formData) {
        body = options.formData;
      } else if (options.body !== undefined) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(options.body);
      }
      return fetchFn(`${normalizedBase}${path}`, {
        method: options.method ?? "GET",
        credentials: config.authMode === "cookie" ? "include" : "omit",
        headers,
        body,
        cache: "no-store",
      });
    };

    let res: Response;
    try {
      res = await exec();
    } catch {
      throw new ApiError(
        "NETWORK_ERROR",
        "Mất kết nối mạng. Vui lòng kiểm tra Wi-Fi hoặc dữ liệu di động.",
        0
      );
    }

    if (res.status === 401 && !options.skipAuthRefresh) {
      const initialErr = await parseErrorResponse(res);
      if (initialErr.code === "INVALID_CREDENTIALS" || initialErr.code === "INVALID_PASSWORD") {
        throw initialErr;
      }
      const refreshStatus = await singleFlightRefresh();
      if (refreshStatus === "ok") {
        try {
          res = await exec();
        } catch {
          throw new ApiError(
            "NETWORK_ERROR",
            "Mất kết nối mạng. Vui lòng kiểm tra Wi-Fi hoặc dữ liệu di động.",
            0
          );
        }
        if (res.status === 401) {
          const retryErr = await parseErrorResponse(res);
          if (retryErr.code !== "INVALID_CREDENTIALS" && retryErr.code !== "INVALID_PASSWORD") {
            onUnauthorizedHandler?.();
          }
          throw retryErr;
        }
      } else if (refreshStatus === "unauthorized") {
        onUnauthorizedHandler?.();
        throw initialErr;
      } else {
        throw new ApiError(
          "NETWORK_ERROR",
          "Mất kết nối tạm thời khi làm mới phiên đăng nhập.",
          0
        );
      }
    }

    if (!res.ok) {
      throw await parseErrorResponse(res);
    }

    const data = await res.json();
    return schema.parse(data);
  }

  return {
    baseUrl: normalizedBase,
    setUnauthorizedHandler: (fn) => {
      onUnauthorizedHandler = fn;
    },
    requestJson,
  };
}
