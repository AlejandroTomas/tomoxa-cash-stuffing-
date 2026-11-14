import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { movementDraftSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../../_lib/handler";

const body = z.object({ parts: z.array(movementDraftSchema).min(2).max(10) });

/** Un gasto pagado con varias formas: todas las partes o ninguna. */
export const POST = ledgerRoute("movements.split", async ({ request, service }) => ok(await service.recordSplit((await parseJson(request, body)).parts), { status: 201 }), { write: true });
