import { z } from "zod";
import { isAppError } from "@/core/errors";
import type { ErrorReport } from "@/core/logger";

/**
 * Errores que pasan en el navegador de cada dispositivo. Se guardan primero en
 * el teléfono (outbox) y se suben al servidor para verlos desde cualquier lado.
 *
 * - error: lo reportó la app con `reportError` (un thunk que falló, etc.).
 * - render: una pantalla tronó al dibujarse (`app/error.tsx`).
 * - unhandled / rejection: una excepción o promesa sin atrapar.
 * - crash: la página se cerró sin despedirse mientras se veía (casi siempre
 *   Safari la reinició por memoria: "Ocurrió un problema varias veces").
 */
export const CLIENT_ERROR_KINDS = ["error", "render", "unhandled", "rejection", "crash"] as const;
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

export const CLIENT_ERROR_KIND_LABELS: Record<ClientErrorKind, string> = {
  error: "Error",
  render: "Pantalla",
  unhandled: "Sin atrapar",
  rejection: "Promesa",
  crash: "Cierre",
};

/** Límites de texto: un reporte nunca pesa más de unos KB. */
export const LIMITS = { message: 500, stack: 4000, details: 2000, short: 200, userAgent: 400 } as const;

export const clientErrorSchema = z.object({
  id: z.string().min(8).max(64),
  kind: z.enum(CLIENT_ERROR_KINDS),
  context: z.string().max(LIMITS.short),
  name: z.string().max(LIMITS.short),
  message: z.string().max(LIMITS.message),
  stack: z.string().max(LIMITS.stack).optional(),
  code: z.string().max(LIMITS.short).optional(),
  debugMessage: z.string().max(LIMITS.message).optional(),
  details: z.string().max(LIMITS.details).optional(),
  /** Ruta donde pasó (`/sobres`). */
  route: z.string().max(LIMITS.short),
  userAgent: z.string().max(LIMITS.userAgent),
  /** Ancho×alto de la ventana y densidad: "390×664 @3". */
  viewport: z.string().max(40),
  online: z.boolean(),
  /** Cuántas veces se repitió antes de subirse. */
  count: z.number().int().min(1).max(100_000),
  firstAt: z.iso.datetime(),
  lastAt: z.iso.datetime(),
});

export type ClientError = z.infer<typeof clientErrorSchema>;

export const clientErrorBatchSchema = z.object({ reports: z.array(clientErrorSchema).min(1).max(50) });

/** Como se guarda y se lee en el servidor: con quién tenía la sesión. */
export interface StoredClientError extends ClientError {
  username: string;
  receivedAt: string;
}

/** Lo que el dispositivo agrega solo (dónde, cuándo y con qué). */
export interface DeviceSnapshot {
  route: string;
  userAgent: string;
  viewport: string;
  online: boolean;
}

export type ClientErrorInput = Pick<ClientError, "kind" | "context" | "name" | "message"> & Partial<Pick<ClientError, "stack" | "code" | "debugMessage">> & { details?: unknown };

export const clip = (text: string | undefined, max: number): string | undefined => (text === undefined ? undefined : text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Los detalles como JSON corto (sin romper con referencias circulares). */
export function detailsText(details: unknown): string | undefined {
  if (details === undefined || details === null) return undefined;
  try {
    return clip(JSON.stringify(details), LIMITS.details);
  } catch {
    return clip(String(details), LIMITS.details);
  }
}

/** Dos reportes iguales (mismo tipo, lugar y mensaje) se cuentan en uno. */
export const fingerprint = (report: Pick<ClientError, "kind" | "context" | "name" | "message" | "route">) =>
  [report.kind, report.context, report.name, report.message, report.route].join("|");

/** Ruido del navegador que no indica un problema de la app. */
const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i];
export const isNoise = (message: string) => NOISE.some((pattern) => pattern.test(message));

/**
 * ¿Vale la pena guardar este reporte de `reportError`? Sí los bugs (cualquier
 * error que no es `AppError`) y las fallas del servidor (5xx). No los casos ya
 * esperados y explicados al usuario: datos inválidos, sesión vencida, sin red…
 */
export function shouldCapture(report: Pick<ErrorReport, "error" | "message">): boolean {
  if (isNoise(report.message ?? "")) return false;
  if (!isAppError(report.error)) return true;
  return report.error.status >= 500 && report.error.name !== "NetworkError";
}

/** "iPhone · Safari 18.1", "Mac · Chrome 131", "Android · Chrome 130"… */
export function deviceLabel(userAgent: string): string {
  const device = /iPhone/.test(userAgent)
    ? "iPhone"
    : /iPad/.test(userAgent)
      ? "iPad"
      : /Android/.test(userAgent)
        ? "Android"
        : /Macintosh|Mac OS X/.test(userAgent)
          ? "Mac"
          : /Windows/.test(userAgent)
            ? "Windows"
            : /Linux/.test(userAgent)
              ? "Linux"
              : "Otro";
  const browser =
    /EdgiOS|Edg\//.test(userAgent)
      ? ["Edge", /(?:EdgiOS|Edg)\/([\d.]+)/]
      : /CriOS|Chrome\//.test(userAgent)
        ? ["Chrome", /(?:CriOS|Chrome)\/([\d]+)/]
        : /FxiOS|Firefox\//.test(userAgent)
          ? ["Firefox", /(?:FxiOS|Firefox)\/([\d]+)/]
          : /Safari\//.test(userAgent)
            ? ["Safari", /Version\/([\d.]+)/]
            : null;
  if (!browser) return device;
  const [name, pattern] = browser as [string, RegExp];
  const version = userAgent.match(pattern)?.[1];
  return `${device} · ${name}${version ? ` ${version}` : ""}`;
}
