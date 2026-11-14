import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { movementDraftSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({ draft: movementDraftSchema });

/** Registra un movimiento si cumple las reglas del libro. */
export const POST = ledgerRoute("movements.record", async ({ request, service }) => ok(await service.record((await parseJson(request, body)).draft), { status: 201 }), { write: true });
