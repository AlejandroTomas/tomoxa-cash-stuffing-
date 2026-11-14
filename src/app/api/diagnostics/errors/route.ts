import { requireUser } from "@/core/auth/server";
import { ok, parseJson, route } from "@/core/http/server";
import { clientErrorBatchSchema } from "@/features/diagnostics/domain/clientError";
import { diagnosticsServer } from "@/features/diagnostics/services/diagnostics.server";

/** Errores de los dispositivos: los sube la outbox de cada navegador y se ven en Ajustes. */
export const GET = route("api.diagnostics.list", async (request) => {
  requireUser(request);
  return ok(await diagnosticsServer.list());
});

export const POST = route("api.diagnostics.save", async (request) => {
  const user = requireUser(request);
  const { reports } = await parseJson(request, clientErrorBatchSchema);
  return ok({ saved: await diagnosticsServer.save(user.username, reports) });
});

export const DELETE = route("api.diagnostics.clear", async (request) => {
  requireUser(request);
  return ok({ deleted: await diagnosticsServer.clear() });
});
