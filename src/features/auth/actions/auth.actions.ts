import { createAsyncThunkWithErrorHandling } from "@/store/utils/createAsyncThunkWithErrorHandling";
import type { SessionInfo, SessionUser } from "../domain/types";
import { authService } from "../services/auth.service";

/** El formulario muestra su propio error (usuario o contraseña): sin alerta global. */
export const login = createAsyncThunkWithErrorHandling<SessionUser, { username: string; password: string }>(
  "auth/login",
  ({ username, password }) => authService.login(username, password),
  { silent: true },
);

export const logout = createAsyncThunkWithErrorHandling<null>("auth/logout", () => authService.logout());

/** Quién tiene la sesión (al abrir la app). Si venció, el cliente HTTP manda a /login. */
export const loadSession = createAsyncThunkWithErrorHandling<SessionInfo>("auth/me", () => authService.me(), { silent: true });
