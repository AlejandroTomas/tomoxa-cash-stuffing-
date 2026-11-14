import { ok } from "@/core/http/server";
import { ledgerRoute } from "./_lib/handler";

/** El libro completo; `null` si nunca se empezó (la app pregunta cómo empezar). */
export const GET = ledgerRoute("open", async ({ service }) => ok(await service.open()));
