import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { isoDateSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../../../_lib/handler";

const body = z.object({ date: isoDateSchema });

/** Cancela un movimiento (registra su inverso). */
export const POST = ledgerRoute("movements.cancel", async ({ request, service, params }) => ok(await service.cancel(params.id, (await parseJson(request, body)).date)), { write: true });
