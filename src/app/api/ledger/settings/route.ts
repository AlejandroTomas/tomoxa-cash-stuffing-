import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { settingsSchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({ settings: settingsSchema });

/** Ingresos recurrentes, pagos programados y preferencias. */
export const PUT = ledgerRoute("settings", async ({ request, service }) => ok(await service.saveSettings((await parseJson(request, body)).settings)), { write: true });
