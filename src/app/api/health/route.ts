import { ok, route } from "@/core/http/server";

/** Chequeo de salud (público): `route()` + `ok()` → `ApiResult<T>`. No toca la base. */
export const GET = route("api.health", async () => ok({ status: "ok", time: new Date().toISOString() }));
