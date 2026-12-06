import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { ledgerRoute } from "../../../_lib/handler";

const body = z.object({ archived: z.boolean() });

/** Archiva o reactiva una categoría. */
export const POST = ledgerRoute("categories.archive", async ({ request, service, params }) => ok(await service.setCategoryArchived(params.id, (await parseJson(request, body)).archived)), { write: true });
