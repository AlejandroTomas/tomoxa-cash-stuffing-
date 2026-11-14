import { ok } from "@/core/http/server";
import { ledgerRoute } from "../../../_lib/handler";

/** Omite esta vez un pago programado. */
export const POST = ledgerRoute("schedules.skip", async ({ service, params }) => ok(await service.skipSchedule(params.id)), { write: true });
