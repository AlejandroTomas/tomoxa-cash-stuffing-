import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { movementDraftSchema } from "@/features/ledger/domain/schemas";
import { IMPORT_MAX } from "@/features/ledger/services/ledger.service";
import { ledgerRoute } from "../../_lib/handler";

const body = z.object({ drafts: z.array(movementDraftSchema).min(1).max(IMPORT_MAX) });

/** Renglones elegidos de un estado de cuenta: todos o ninguno. */
export const POST = ledgerRoute("movements.batch", async ({ request, service }) => ok(await service.recordMany((await parseJson(request, body)).drafts), { status: 201 }), { write: true });
