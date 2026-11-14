import "server-only";

import { UnauthenticatedError } from "@/core/errors";
import { serverEnv } from "@/core/env/server";
import { verifyPassword } from "./password";
import { cookieFrom, createSessionToken, readSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "./session";

/** Lo que el resto de la app sabe del usuario (nunca el hash). */
export interface SessionUser {
  username: string;
  name: string;
}

// Se compara contra este hash cuando el usuario no existe, para tardar lo mismo
// y no revelar qué usuarios hay. (Es el hash de una contraseña aleatoria descartada.)
const DECOY_HASH = "scrypt.yNfGvJ8qS9eX0b2kHn4w6A.AY7Uq3f3S3kXQ6G1o8m2qzv9cXb5lWm3dH1t0r9pYk4";

/** Usuario y contraseña correctos → el usuario; si no, `null` (sin decir cuál falló). */
export async function authenticate(username: string, password: string): Promise<SessionUser | null> {
  const user = serverEnv().AUTH_USERS.find((candidate) => candidate.username === username.trim().toLowerCase());
  const valid = await verifyPassword(password, user?.passwordHash ?? DECOY_HASH);
  return user && valid ? { username: user.username, name: user.name } : null;
}

/** El usuario de la sesión de esta petición, o `null`. */
export function sessionUser(request: Request): SessionUser | null {
  const session = readSessionToken(cookieFrom(request.headers.get("cookie"), SESSION_COOKIE), serverEnv().AUTH_SECRET);
  const user = session && serverEnv().AUTH_USERS.find((candidate) => candidate.username === session.username);
  return user ? { username: user.username, name: user.name } : null;
}

/** Todos los usuarios (comparten el libro): para mostrar quién registró cada movimiento. */
export function members(): SessionUser[] {
  return serverEnv().AUTH_USERS.map(({ username, name }) => ({ username, name }));
}

/** Para los Route Handlers privados: sin sesión válida responde 401. */
export function requireUser(request: Request): SessionUser {
  const user = sessionUser(request);
  if (!user) throw new UnauthenticatedError();
  return user;
}

const secure = () => process.env.NODE_ENV === "production";

/** `Set-Cookie` que abre la sesión. */
export function sessionCookie(username: string): string {
  const token = createSessionToken(username, serverEnv().AUTH_SECRET);
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure() ? "; Secure" : ""}`;
}

/** `Set-Cookie` que la cierra. */
export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure() ? "; Secure" : ""}`;
}
