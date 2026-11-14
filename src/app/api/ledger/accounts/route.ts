import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { accountInputSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({ input: accountInputSchema });

/** Crea o edita una cuenta (una tarjeta nueva crea su sobre de reserva). */
export const PUT = ledgerRoute("accounts.save", async ({ request, service }) => ok(await service.saveAccount((await parseJson(request, body)).input)), { write: true });
