import { ok } from "@/core/http/server";
import { ledgerRoute } from "../../../_lib/handler";

/** Archiva un apartado vacío. */
export const POST = ledgerRoute("stashes.archive", async ({ service, params }) => ok(await service.archiveStash(params.id)), { write: true });
