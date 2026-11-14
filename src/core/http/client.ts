import {
  AppError,
  ConflictError,
  NetworkError,
  NotFoundError,
  PermissionDeniedError,
  ServerError,
  UnauthenticatedError,
  ValidationError,
} from "@/core/errors";
import { isApiResult, type ApiFailure } from "./api-result";

/**
 * Cliente de la API propia (`app/api/**`). Solo lo usan los `repositories/`.
 * Lee `ApiResult<T>` y convierte cada fallo en el `AppError` que le toca, con
 * el mensaje seguro que mandó el servidor.
 */

type Method = "GET" | "POST" | "PUT" | "DELETE";

let onUnauthenticated: (() => void) | null = null;

/** Qué hacer cuando la sesión venció (p. ej. ir a /login). Se registra al arrancar. */
export function registerUnauthenticatedHandler(handler: () => void) {
  onUnauthenticated = handler;
}

function toError(status: number, body: ApiFailure | null): AppError {
  const message = body?.message;
  const options = { code: body?.code, debugMessage: `HTTP ${status}` };
  switch (status) {
    case 401:
      return new UnauthenticatedError(message, options);
    case 403:
      return new PermissionDeniedError(message, options);
    case 404:
      return new NotFoundError(message, options);
    case 409:
      return new ConflictError(message, options);
    case 400:
    case 422:
      return new ValidationError(message, { ...options, fieldErrors: body?.fieldErrors });
    default:
      return status === 429 || status >= 500 ? new ServerError(message, options) : new AppError(message ?? "No se pudo completar la acción.", options);
  }
}

export async function apiRequest<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw new NetworkError(undefined, { cause: error });
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (response.ok && isApiResult(parsed) && parsed.ok) return parsed.data as T;
  const failure = isApiResult(parsed) && !parsed.ok ? parsed : null;
  if (response.status === 401) onUnauthenticated?.();
  throw toError(response.ok ? 500 : response.status, failure);
}

export const http = {
  get: <T>(path: string) => apiRequest<T>("GET", path),
  post: <T>(path: string, body?: unknown) => apiRequest<T>("POST", path, body ?? {}),
  put: <T>(path: string, body: unknown) => apiRequest<T>("PUT", path, body),
  delete: <T>(path: string) => apiRequest<T>("DELETE", path),
};
