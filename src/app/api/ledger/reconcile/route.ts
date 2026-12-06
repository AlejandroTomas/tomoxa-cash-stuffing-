import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { isoDateSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({
  date: isoDateSchema,
  counts: z.record(z.string().min(1).max(100), z.number().int().nonnegative()),
  releaseStashes: z.boolean(),
});

/** Cuadrar con lo contado: libera apartados y ajusta cada cuenta (todo o nada). */
export const POST = ledgerRoute("reconcile", async ({ request, service }) => ok(await service.reconcile(await parseJson(request, body)), { status: 201 }), { write: true });
