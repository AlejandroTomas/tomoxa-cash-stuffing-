import { z } from "zod";
import { authenticate, sessionCookie } from "@/core/auth/server";
import { loginThrottle } from "@/core/auth/throttle";
import { AppError, UnauthenticatedError } from "@/core/errors";
import { ok, parseJson, route } from "@/core/http/server";

const body = z.object({ username: z.string().trim().min(1, "Escribe tu usuario.").max(40), password: z.string().min(1, "Escribe tu contraseña.").max(200) });

class TooManyAttemptsError extends AppError {
  override readonly status = 429;
}

const clientKey = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";

/** Inicia sesión con usuario y contraseña (sin registro: los usuarios están en AUTH_USERS). */
export const POST = route("api.auth.login", async (request) => {
  const key = clientKey(request);
  const minutes = loginThrottle.blockedFor(key);
  if (minutes) throw new TooManyAttemptsError(`Demasiados intentos. Espera ${minutes} min y vuelve a intentar.`, { code: "TOO_MANY_ATTEMPTS" });
  const { username, password } = await parseJson(request, body);
  const user = await authenticate(username, password);
  if (!user) {
    loginThrottle.fail(key);
    throw new UnauthenticatedError("Usuario o contraseña incorrectos.", { code: "BAD_CREDENTIALS" });
  }
  loginThrottle.succeed(key);
  const response = ok(user);
  response.headers.append("Set-Cookie", sessionCookie(user.username));
  return response;
});
