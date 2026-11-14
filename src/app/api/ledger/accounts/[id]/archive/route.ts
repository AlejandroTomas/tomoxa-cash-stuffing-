import { ok } from "@/core/http/server";
import { ledgerRoute } from "../../../_lib/handler";

/** Archiva una cuenta sin saldo (una tarjeta, con su reserva). */
export const POST = ledgerRoute("accounts.archive", async ({ service, params }) => ok(await service.archiveAccount(params.id)), { write: true });
