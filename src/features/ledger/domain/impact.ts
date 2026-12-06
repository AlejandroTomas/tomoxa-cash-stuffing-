import { computeBalances, effectsOf, type Balances } from "./balances";
import { budgetRange, isLiveExpense } from "./budget";
import { splitParts } from "./details";
import type { BudgetPeriod, LedgerSettings, LedgerSnapshot, Movement } from "./types";

/**
 * Qué cambió un movimiento: cómo estaban las cuentas (y el tope de su
 * categoría) justo antes y cómo quedaron con él. "Justo antes" = el libro con
 * los movimientos anteriores en el orden en que pasaron (fecha y luego hora de
 * registro). Un pago dividido cuenta como uno solo.
 */

/** Un saldo que el movimiento tocó. */
export interface BalanceChange {
  target: "account" | "debt" | "stash";
  /** Cuenta, o apartado. */
  id: string;
  /** En un apartado: en qué cuenta. */
  accountId?: string;
  beforeMinor: number;
  afterMinor: number;
  /** Cómo está hoy (con todo lo que pasó después). */
  nowMinor: number;
}

/** El tope de la categoría en el periodo del gasto, antes y con él. */
export interface BudgetChange {
  categoryId: string;
  period: BudgetPeriod;
  range: { start: string; end: string };
  budgetMinor: number;
  beforeMinor: number;
  afterMinor: number;
}

/** Orden en que pasaron las cosas: día y, dentro del día, hora de registro. */
const orderKey = (movement: Movement) => `${movement.date}|${movement.createdAt}|${movement.id}`;

const read = (balances: Balances, change: Pick<BalanceChange, "target" | "id" | "accountId">) =>
  change.target === "stash" ? (balances.stashes[change.id]?.[change.accountId ?? ""] ?? 0) : change.target === "debt" ? (balances.debt[change.id] ?? 0) : (balances.accounts[change.id] ?? 0);

/** Los saldos que tocó `movement` (o su grupo, si es un pago dividido): antes, después y hoy. */
export function balanceChanges(snapshot: LedgerSnapshot, movement: Movement): BalanceChange[] {
  const accountsById = new Map(snapshot.accounts.map((account) => [account.id, account]));
  const group = movement.kind === "reversal" ? [movement] : splitParts(movement, snapshot.movements);
  const groupIds = new Set(group.map((part) => part.id));
  const first = group.map(orderKey).sort()[0];
  const prior = snapshot.movements.filter((other) => !groupIds.has(other.id) && orderKey(other) < first);

  // Qué saldos toca: los de sus efectos (una cancelación, los de su original).
  const original = movement.kind === "reversal" ? snapshot.movements.find((other) => other.id === movement.reversalOf) : undefined;
  const sources = original ? [original] : group;
  const seen = new Map<string, Pick<BalanceChange, "target" | "id" | "accountId">>();
  for (const part of sources) {
    for (const effect of effectsOf(part, accountsById)) {
      const key = `${effect.target}:${effect.id}:${effect.accountId ?? ""}`;
      if (!seen.has(key)) seen.set(key, { target: effect.target, id: effect.id, ...(effect.accountId ? { accountId: effect.accountId } : {}) });
    }
  }

  const before = computeBalances({ ...snapshot, movements: prior });
  const after = computeBalances({ ...snapshot, movements: [...prior, ...group] });
  const now = computeBalances(snapshot);
  return [...seen.values()].map((change) => ({ ...change, beforeMinor: read(before, change), afterMinor: read(after, change), nowMinor: read(now, change) }));
}

/**
 * Cómo iba el tope de la categoría de un gasto en su periodo (semana, quincena
 * o mes de ese día) antes del gasto y con él. `null` si no es un gasto vivo o
 * su categoría no tiene tope.
 */
export function budgetChange(snapshot: LedgerSnapshot, movement: Movement, reversed: Readonly<Record<string, string>>, weekStartsOn: LedgerSettings["weekStartsOn"]): BudgetChange | null {
  if (!isLiveExpense(movement, reversed) || !movement.categoryId) return null;
  const category = snapshot.categories.find((candidate) => candidate.id === movement.categoryId);
  if (!category?.budget) return null;
  const range = budgetRange(movement.date, category.budget.period, weekStartsOn);
  const group = splitParts(movement, snapshot.movements);
  const groupIds = new Set(group.map((part) => part.id));
  const first = group.map(orderKey).sort()[0];
  let beforeMinor = 0;
  for (const other of snapshot.movements) {
    if (groupIds.has(other.id) || !isLiveExpense(other, reversed) || other.categoryId !== category.id) continue;
    if (other.date < range.start || other.date > range.end || orderKey(other) >= first) continue;
    beforeMinor += other.amountMinor;
  }
  const own = group.reduce((sum, part) => sum + part.amountMinor, 0);
  return { categoryId: category.id, period: category.budget.period, range, budgetMinor: category.budget.amountMinor, beforeMinor, afterMinor: beforeMinor + own };
}
