import { computeBalances, type Balances } from "./balances";
import { formatMinor } from "./money";
import type { Account, LedgerSnapshot } from "./types";
import type { MovementDraft } from "./validation";

/**
 * Cuadrar: dejar el libro igual a lo que hay de verdad, sin borrar nada.
 *
 * 1. (Opcional) Todo lo apartado regresa a libre (`release`).
 * 2. Por cada cuenta contada, un `adjustment` por la diferencia: en efectivo y
 *    débito contra el saldo; en una tarjeta, contra la deuda.
 *
 * Los ajustes no son gastos ni ingresos: no cuentan en topes ni en reportes.
 */
export interface ReconcileInput {
  date: string;
  /** Lo contado, en centavos: saldo real (efectivo, débito) o deuda real (tarjeta). Cuenta sin dato = no se toca. */
  counts: Readonly<Record<string, number>>;
  /** Regresar a libre todo lo apartado. */
  releaseStashes: boolean;
}

/** Un renglón de la tabla del cuadre. */
export interface ReconcileLine {
  account: Account;
  /** Lo que dice la app: saldo o, en una tarjeta, deuda. */
  appMinor: number;
  /** Lo apartado en esta cuenta (efectivo o débito). */
  stashedMinor: number;
  countedMinor: number | null;
  /** Contado − app (0 si no se contó). */
  differenceMinor: number;
}

/** Lo que dice la app de una cuenta: saldo (efectivo/débito) o deuda (tarjeta). */
export const appAmount = (account: Account, balances: Balances) => (account.kind === "credit" ? (balances.debt[account.id] ?? 0) : (balances.accounts[account.id] ?? 0));

/** Lo apartado en una cuenta, sumando todos los apartados. */
export const stashedInAccount = (accountId: string, balances: Balances) =>
  Object.values(balances.stashes).reduce((sum, byAccount) => sum + Math.max(0, byAccount[accountId] ?? 0), 0);

/** La tabla del cuadre: cuentas activas en orden (efectivo, débito, tarjetas). */
export function reconcileLines(snapshot: LedgerSnapshot, counts: Readonly<Record<string, number>>, balances = computeBalances(snapshot)): ReconcileLine[] {
  const order = { cash: 0, debit: 1, credit: 2 } as const;
  return snapshot.accounts
    .filter((account) => !account.archived)
    .sort((a, b) => order[a.kind] - order[b.kind])
    .map((account) => {
      const appMinor = appAmount(account, balances);
      const counted = counts[account.id];
      const countedMinor = counted === undefined ? null : counted;
      return { account, appMinor, stashedMinor: account.kind === "credit" ? 0 : stashedInAccount(account.id, balances), countedMinor, differenceMinor: countedMinor === null ? 0 : countedMinor - appMinor };
    });
}

/** Los movimientos del cuadre, en el orden en que se validan: primero lo que sale de apartados, luego los ajustes. */
export function reconcileDrafts(snapshot: LedgerSnapshot, { date, counts, releaseStashes }: ReconcileInput): MovementDraft[] {
  const balances = computeBalances(snapshot);
  const drafts: MovementDraft[] = [];
  if (releaseStashes) {
    for (const stash of snapshot.stashes) {
      for (const [accountId, amountMinor] of Object.entries(balances.stashes[stash.id] ?? {})) {
        if (amountMinor > 0) drafts.push({ kind: "release", date, amountMinor, concept: `Cuadre: sale de ${stash.name}`.slice(0, 80), accountId, stashId: stash.id });
      }
    }
  }
  for (const line of reconcileLines(snapshot, counts, balances)) {
    if (!line.differenceMinor) continue;
    drafts.push({
      kind: "adjustment",
      date,
      amountMinor: Math.abs(line.differenceMinor),
      concept: `Ajuste de conteo: ${line.account.name}`.slice(0, 80),
      accountId: line.account.id,
      direction: line.differenceMinor > 0 ? "up" : "down",
    });
  }
  return drafts;
}

/**
 * Problema con lo contado (o `null`): solo cuentas activas, montos enteros de 0
 * en adelante y, si los apartados se quedan, al menos lo apartado en esa cuenta
 * (si no, el apartado sería más grande que el dinero que hay).
 */
export function checkCounts(snapshot: LedgerSnapshot, { counts, releaseStashes }: Pick<ReconcileInput, "counts" | "releaseStashes">): string | null {
  const balances = computeBalances(snapshot);
  for (const [accountId, value] of Object.entries(counts)) {
    const account = snapshot.accounts.find((candidate) => candidate.id === accountId);
    if (!account || account.archived) return "Una de las cuentas ya no existe o está archivada.";
    if (!Number.isSafeInteger(value) || value < 0) return `Escribe un monto de 0 en adelante para ${account.name}.`;
    const stashed = account.kind === "credit" ? 0 : stashedInAccount(accountId, balances);
    if (!releaseStashes && value < stashed) return `En ${account.name} tienes ${formatMinor(stashed)} apartados: cuenta al menos eso o regresa lo apartado a libre.`;
  }
  return null;
}
