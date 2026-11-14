import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({ mode: z.enum(["empty", "sample"]) });

/** Empieza (o reinicia) el libro compartido de cero o con el ejemplo. */
export const POST = ledgerRoute("start", async ({ request, service }) => ok(await service.start((await parseJson(request, body)).mode)), { write: true });
