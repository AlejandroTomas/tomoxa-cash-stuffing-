import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Sesión sin estado: una cookie firmada con HMAC-SHA256 que dice quién es y
 * hasta cuándo vale. No hay tabla de sesiones: cerrar sesión borra la cookie y
 * cambiar `AUTH_SECRET` invalida todas.
 */
export const SESSION_COOKIE = "ahorroxa_session";
/** 60 días: es una app personal en dispositivos propios. */
export const SESSION_MAX_AGE_SECONDS = 60 * 24 * 60 * 60;

export interface Session {
  username: string;
  /** Vence (segundos desde 1970). */
  exp: number;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

export function createSessionToken(username: string, secret: string, now = Date.now()): string {
  const session: Session = { username, exp: Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/** La sesión si la firma es válida y no ha vencido; si no, `null`. */
export function readSessionToken(token: string | undefined, secret: string, now = Date.now()): Session | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<Session>;
    if (typeof session.username !== "string" || typeof session.exp !== "number") return null;
    return session.exp * 1000 > now ? { username: session.username, exp: session.exp } : null;
  } catch {
    return null;
  }
}

/** Lee una cookie de la cabecera `Cookie` (los Route Handlers reciben un `Request` estándar). */
export function cookieFrom(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}
