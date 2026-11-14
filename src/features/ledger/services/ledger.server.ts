import "server-only";

import { mongoLedgerRepository } from "../repositories/ledger.mongo";
import { createLedgerService, type LedgerService } from "./ledger.service";

/**
 * El servicio del libro en el servidor: las mismas reglas, guardando en
 * MongoDB y firmando cada movimiento con quien lo registra.
 */
export function ledgerServiceFor(username: string): LedgerService {
  return createLedgerService({ repository: mongoLedgerRepository, now: () => new Date(), newId: () => crypto.randomUUID(), actor: username });
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Las escrituras validan contra lo guardado y luego guardan: si dos llegan a la
 * vez (los dos usuarios), la segunda espera a la primera para validar contra
 * datos frescos. Vale dentro de un proceso, que es como corre la app personal.
 */
export function serialized<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}
