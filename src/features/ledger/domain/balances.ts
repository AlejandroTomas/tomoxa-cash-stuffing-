import type { Account, LedgerSnapshot, Movement } from "./types";

/** Compra a meses sin intereses (2 o más mensualidades). */
export const isInstallmentPurchase = (movement: Movement) => movement.kind === "expense" && (movement.installments ?? 1) > 1;

/** Cambio que un movimiento produce en un saldo. `accountId` solo en apartados (en qué cuenta está). */
export interface Effect {
  target: "account" | "debt" | "stash";
  id: string;
  accountId?: string;
  delta: number;
}

/**
 * Efectos de un movimiento (sin `reversal`, que es el inverso de su original).
 * Las tarjetas no tienen "saldo": llevan deuda. Lo reservado para pagarlas no
 * es un movimiento: se calcula de la deuda (ver `cardReserves`).
 */
export function effectsOf(movement: Movement, accountsById: ReadonlyMap<string, Account>): Effect[] {
  const a = movement.amountMinor;
  const account = (id: string | undefined, delta: number): Effect[] => (id ? [{ target: accountsById.get(id)?.kind === "credit" ? "debt" : "account", id, delta }] : []);
  const stash = (delta: number): Effect[] => (movement.stashId && movement.accountId ? [{ target: "stash", id: movement.stashId, accountId: movement.accountId, delta }] : []);
  switch (movement.kind) {
    case "income":
      return account(movement.accountId, a);
    case "expense": {
      const kind = movement.accountId ? accountsById.get(movement.accountId)?.kind : undefined;
      // Con tarjeta sube la deuda; con débito o efectivo baja la cuenta (y el apartado, si salió de uno).
      return kind === "credit" ? account(movement.accountId, a) : [...account(movement.accountId, -a), ...stash(-a)];
    }
    case "transfer":
      return [...account(movement.accountId, -a), ...account(movement.toAccountId, a)];
    case "cardPayment":
      return [...account(movement.accountId, -a), ...account(movement.toAccountId, -a)];
    case "setAside":
      return stash(a);
    case "release":
      return stash(-a);
    case "adjustment":
      return account(movement.accountId, movement.direction === "down" ? -a : a);
    case "reversal":
      return [];
  }
}

export interface Balances {
  /** Saldo de cada cuenta de débito o efectivo. */
  accounts: Record<string, number>;
  /** Deuda de cada tarjeta de crédito. */
  debt: Record<string, number>;
  /** Apartados: id del apartado → id de la cuenta → monto. */
  stashes: Record<string, Record<string, number>>;
  /** Movimientos cancelados (id del original → id de su cancelación). */
  reversed: Record<string, string>;
}

/** Saldos a partir de los movimientos. Nada se guarda: siempre se recalcula. */
export function computeBalances({ accounts, stashes, movements }: Pick<LedgerSnapshot, "accounts" | "stashes" | "movements">): Balances {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const byId = new Map(movements.map((movement) => [movement.id, movement]));
  const balances: Balances = { accounts: {}, debt: {}, stashes: {}, reversed: {} };
  for (const account of accounts) {
    if (account.kind === "credit") balances.debt[account.id] = 0;
    else balances.accounts[account.id] = 0;
  }
  for (const stash of stashes) balances.stashes[stash.id] = {};
  const apply = (effects: Effect[], sign: 1 | -1) => {
    for (const { target, id, accountId, delta } of effects) {
      if (target === "stash" && accountId) {
        const byAccount = (balances.stashes[id] ??= {});
        byAccount[accountId] = (byAccount[accountId] ?? 0) + sign * delta;
        continue;
      }
      const bucket = target === "account" ? balances.accounts : balances.debt;
      bucket[id] = (bucket[id] ?? 0) + sign * delta;
    }
  };
  for (const movement of movements) {
    if (movement.kind !== "reversal") {
      apply(effectsOf(movement, accountsById), 1);
      continue;
    }
    const original = movement.reversalOf ? byId.get(movement.reversalOf) : undefined;
    if (!original || original.kind === "reversal" || balances.reversed[original.id]) continue;
    balances.reversed[original.id] = movement.id;
    apply(effectsOf(original, accountsById), -1);
  }
  return balances;
}

/** Total de un apartado (todas sus cuentas). */
export const stashTotal = (balances: Balances, stashId: string) => Object.values(balances.stashes[stashId] ?? {}).reduce((sum, value) => sum + value, 0);

/** Lo apartado dentro de una cuenta (todos los apartados). */
export function stashedIn(balances: Balances, accountId: string): number {
  let total = 0;
  for (const byAccount of Object.values(balances.stashes)) total += byAccount[accountId] ?? 0;
  return total;
}

/**
 * Lo que se reserva en cada débito para pagar las tarjetas que se pagan desde
 * ahí: la deuda menos las mensualidades a meses que todavía no se cobran
 * (`deferred`, por tarjeta). Cuenta de débito → centavos.
 */
export function cardReserves(accounts: readonly Account[], balances: Balances, deferred: Readonly<Record<string, number>> = {}): Record<string, number> {
  const reserves: Record<string, number> = {};
  for (const account of accounts) {
    if (account.kind !== "credit" || !account.card) continue;
    const due = Math.max(0, (balances.debt[account.id] ?? 0) - (deferred[account.id] ?? 0));
    const target = account.card.payFromAccountId;
    reserves[target] = (reserves[target] ?? 0) + due;
  }
  return reserves;
}

/** Una cuenta de efectivo o débito, desglosada. Siempre: libre + apartado + para tarjetas = saldo. */
export interface AccountPosition {
  account: Account;
  balanceMinor: number;
  /** Lo apartado aquí (Ahorros…). */
  stashedMinor: number;
  /** Lo reservado aquí para pagar tarjetas (solo débito). */
  forCardsMinor: number;
  /** Lo que se puede usar sin tocar apartados ni tarjetas. Negativo = no alcanza. */
  freeMinor: number;
}

/** Cada cuenta de efectivo y débito (activa, o archivada con dinero) con su desglose. */
export function accountPositions(accounts: readonly Account[], balances: Balances, deferred: Readonly<Record<string, number>> = {}): AccountPosition[] {
  const reserves = cardReserves(accounts, balances, deferred);
  return accounts
    .filter((account) => account.kind !== "credit")
    .map((account) => {
      const balanceMinor = balances.accounts[account.id] ?? 0;
      const stashedMinor = stashedIn(balances, account.id);
      const forCardsMinor = reserves[account.id] ?? 0;
      return { account, balanceMinor, stashedMinor, forCardsMinor, freeMinor: balanceMinor - stashedMinor - forCardsMinor };
    })
    .filter((position) => !position.account.archived || position.balanceMinor !== 0 || position.stashedMinor !== 0 || position.forCardsMinor !== 0);
}

/** Libre de una cuenta (efectivo o débito). */
export function freeIn(accounts: readonly Account[], balances: Balances, accountId: string, deferred: Readonly<Record<string, number>> = {}): number {
  const reserves = cardReserves(accounts, balances, deferred);
  return (balances.accounts[accountId] ?? 0) - stashedIn(balances, accountId) - (reserves[accountId] ?? 0);
}

/** Totales por tipo de cuenta: todo el efectivo y todo el débito, con su libre. */
export interface MoneyTotals {
  cash: { balanceMinor: number; freeMinor: number };
  debit: { balanceMinor: number; freeMinor: number; forCardsMinor: number };
  stashedMinor: number;
  debtMinor: number;
}

export function moneyTotals(positions: readonly AccountPosition[], balances: Balances): MoneyTotals {
  const totals: MoneyTotals = { cash: { balanceMinor: 0, freeMinor: 0 }, debit: { balanceMinor: 0, freeMinor: 0, forCardsMinor: 0 }, stashedMinor: 0, debtMinor: 0 };
  for (const position of positions) {
    const bucket = position.account.kind === "cash" ? totals.cash : totals.debit;
    bucket.balanceMinor += position.balanceMinor;
    bucket.freeMinor += position.freeMinor;
    if (position.account.kind === "debit") totals.debit.forCardsMinor += position.forCardsMinor;
    totals.stashedMinor += position.stashedMinor;
  }
  totals.debtMinor = Object.values(balances.debt).reduce((sum, value) => sum + value, 0);
  return totals;
}
