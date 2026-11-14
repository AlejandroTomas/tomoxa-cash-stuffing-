import { ok } from "@/core/http/server";
import { ledgerRoute } from "../../../_lib/handler";

/** Archiva un sobre vacío. */
export const POST = ledgerRoute("envelopes.archive", async ({ service, params }) => ok(await service.archiveEnvelope(params.id)), { write: true });
