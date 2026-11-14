import { ValidationError } from "@/core/errors";
import type { SessionUser } from "../domain/types";
import { authApiRepository } from "../repositories/auth.api";

/** services/: iniciar y cerrar sesión. Las credenciales se revisan en el servidor. */
export const authService = {
  async login(username: string, password: string): Promise<SessionUser> {
    if (!username.trim() || !password) throw new ValidationError("Escribe tu usuario y tu contraseña.");
    return authApiRepository.login(username.trim().toLowerCase(), password);
  },
  logout: () => authApiRepository.logout(),
  me: () => authApiRepository.me(),
};
