import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { isoDateSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../../../_lib/handler";

const body = z.object({ date: isoDateSchema, amountMinor: z.number().int().positive() });

/** Registra el pago programado que tocaba y lo pasa a su siguiente fecha. */
export const POST = ledgerRoute("schedules.confirm", async ({ request, service, params }) => ok(await service.confirmSchedule(params.id, await parseJson(request, body)), { status: 201 }), { write: true });
