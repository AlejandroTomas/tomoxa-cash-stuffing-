import { http } from "@/core/http/client";
import type { SessionInfo, SessionUser } from "../domain/types";

/** Sesión a través de la API propia (`app/api/auth/**`). */
export const authApiRepository = {
  login: (username: string, password: string) => http.post<SessionUser>("/api/auth/login", { username, password }),
  logout: () => http.post<null>("/api/auth/logout"),
  me: () => http.get<SessionInfo>("/api/auth/me"),
};
