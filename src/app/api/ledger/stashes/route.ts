import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { stashSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({ stash: stashSchema });

/** Crea o edita un apartado. */
export const PUT = ledgerRoute("stashes.save", async ({ request, service }) => ok(await service.saveStash((await parseJson(request, body)).stash)), { write: true });
