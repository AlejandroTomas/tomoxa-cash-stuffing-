import { members, requireUser } from "@/core/auth/server";
import { ok, route } from "@/core/http/server";

/** Quién tiene la sesión abierta y con quién comparte el libro (401 si nadie). */
export const GET = route("api.auth.me", async (request) => ok({ user: requireUser(request), members: members() }));
