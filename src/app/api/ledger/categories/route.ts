import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { categorySchema } from "@/features/ledger/domain/schemas";
import { ledgerRoute } from "../_lib/handler";

const body = z.object({ category: categorySchema });

/** Crea o edita una categoría. */
export const PUT = ledgerRoute("categories.save", async ({ request, service }) => ok(await service.saveCategory((await parseJson(request, body)).category)), { write: true });
