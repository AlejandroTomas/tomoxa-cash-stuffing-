import { z } from "zod";
import { ok, parseJson } from "@/core/http/server";
import { ledgerRoute } from "../_lib/handler";

/** 10 MB de texto: miles de movimientos. */
const body = z.object({ text: z.string().min(2).max(10_000_000) });

/** Respaldo del libro (JSON). */
export const GET = ledgerRoute("backup.export", async ({ service }) => ok(await service.exportBackup()));

/** Reemplaza el libro con un respaldo, solo si es válido completo. */
export const POST = ledgerRoute("backup.import", async ({ request, service }) => ok(await service.importBackup((await parseJson(request, body)).text)), { write: true });
