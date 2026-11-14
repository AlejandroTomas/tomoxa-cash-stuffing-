import "server-only";

import { requireUser, type SessionUser } from "@/core/auth/server";
import { route } from "@/core/http/server";
import { ledgerServiceFor, serialized } from "@/features/ledger/services/ledger.server";
import type { LedgerService } from "@/features/ledger/services/ledger.service";

interface LedgerContext {
  request: Request;
  user: SessionUser;
  service: LedgerService;
  /** Parámetros de la ruta (`[id]`). */
  params: Record<string, string>;
}

type Params = { params: Promise<Record<string, string>> };

/**
 * Route Handler del libro: exige sesión, arma el servicio con el usuario y
 * responde `ApiResult`. Las escrituras (`write: true`) van en fila.
 */
export function ledgerRoute(name: string, handler: (context: LedgerContext) => Promise<Response>, { write = false } = {}) {
  return route<Params>(`api.ledger.${name}`, async (request, context) => {
    const user = requireUser(request);
    const params = (await context?.params) ?? {};
    const run = () => handler({ request, user, service: ledgerServiceFor(user.username), params });
    return write ? serialized(run) : run();
  });
}
