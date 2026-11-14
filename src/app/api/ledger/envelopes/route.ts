import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { envelopeSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({ envelope: envelopeSchema });

/** Crea o edita un sobre. */
export const PUT = ledgerRoute("envelopes.save", async ({ request, service }) => ok(await service.saveEnvelope((await parseJson(request, body)).envelope)), { write: true });
