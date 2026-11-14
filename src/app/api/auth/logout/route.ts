import { clearedSessionCookie } from "@/core/auth/server";
import { ok, route } from "@/core/http/server";

/** Cierra la sesión en este dispositivo. */
export const POST = route("api.auth.logout", async () => {
  const response = ok(null);
  response.headers.append("Set-Cookie", clearedSessionCookie());
  return response;
});
