/** Quien tiene la sesión abierta. Los usuarios se definen en `AUTH_USERS` (no hay registro). */
export interface SessionUser {
  username: string;
  name: string;
}

/** La sesión y los usuarios con quienes se comparte el libro. */
export interface SessionInfo {
  user: SessionUser;
  members: SessionUser[];
}

/** Iniciales para el avatar: "Alejandro Cruz" → "AC". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? `${words[0][0]}${words[1][0]}` : (words[0] ?? "?").slice(0, 2)).toLocaleUpperCase("es");
}
