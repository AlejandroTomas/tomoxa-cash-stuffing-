import { isInstallmentPurchase } from "./balances";
import { cutoffDateIn, statementPeriodFor } from "./statement";
import { parseLocalDate } from "@/utils/localDate";
import type { Account, CardSettings, Movement } from "./types";

/**
 * Compras a meses sin intereses. La compra sube la deuda completa, pero en el
 * débito solo se reserva lo que ya se cobró en un corte: cada corte cobra una
 * mensualidad, empezando por el corte del periodo de la compra.
 */

/** Plazos que se ofrecen al registrar. */
export const INSTALLMENT_OPTIONS = [3, 6, 9, 12, 18, 24] as const;
export const MAX_INSTALLMENTS = 48;

/** Mensualidad `n` (1…months) en centavos: iguales, y la última absorbe el redondeo. */
export function installmentAmount(totalMinor: number, months: number, n: number): number {
  const base = Math.floor(totalMinor / months);
  return n === months ? totalMinor - base * (months - 1) : base;
}

/** Corte en que se cobra cada mensualidad (índice 0 = mensualidad 1). */
export function installmentCutoffs(purchaseDate: string, cutoffDay: number, months: number): string[] {
  const first = parseLocalDate(statementPeriodFor(purchaseDate, cutoffDay, 0).cutoff);
  return Array.from({ length: months }, (_, index) => cutoffDateIn(first.getFullYear(), first.getMonth() + index, cutoffDay));
}

/** Lo que la compra ya cargó al estado de cuenta en cortes hasta `date` (incluido). */
export function billedThrough(purchase: Movement, cutoffDay: number, date: string): number {
  const months = purchase.installments ?? 1;
  return installmentCutoffs(purchase.date, cutoffDay, months).reduce((sum, cutoff, index) => (cutoff <= date ? sum + installmentAmount(purchase.amountMinor, months, index + 1) : sum), 0);
}

export interface Installment {
  number: number;
  amountMinor: number;
  cutoff: string;
  /** Fecha límite de pago de ese corte. */
  due: string;
}

export interface InstallmentPlan {
  purchase: Movement;
  account: Account & { card: CardSettings };
  months: number;
  /** Mensualidades ya cobradas en un corte (corte ≤ hoy). */
  billed: number;
  /** Próxima mensualidad por cobrar; `null` si ya se cobraron todas. */
  next: Installment | null;
  /** Lo que todavía no se cobra (no se reserva en el débito hasta su corte). */
  deferredMinor: number;
}

const isCard = (account: Account): account is Account & { card: CardSettings } => account.kind === "credit" && Boolean(account.card);

/** Compras a meses vigentes (no canceladas, con mensualidades por cobrar o recién terminadas) a `today`. */
export function installmentPlans(accounts: readonly Account[], movements: readonly Movement[], reversed: Readonly<Record<string, string>>, today: string): InstallmentPlan[] {
  const cards = new Map(accounts.filter(isCard).map((account) => [account.id, account]));
  const plans: InstallmentPlan[] = [];
  for (const purchase of movements) {
    if (!isInstallmentPurchase(purchase) || reversed[purchase.id]) continue;
    const account = purchase.accountId ? cards.get(purchase.accountId) : undefined;
    if (!account) continue;
    const months = purchase.installments ?? 1;
    const { cutoffDay, paymentDays } = account.card;
    const cutoffs = installmentCutoffs(purchase.date, cutoffDay, months);
    const billed = cutoffs.filter((cutoff) => cutoff <= today).length;
    const amount = (n: number) => installmentAmount(purchase.amountMinor, months, n);
    const next = billed < months ? { number: billed + 1, amountMinor: amount(billed + 1), cutoff: cutoffs[billed], due: statementPeriodFor(cutoffs[billed], cutoffDay, paymentDays).due } : null;
    plans.push({
      purchase,
      account,
      months,
      billed,
      next,
      deferredMinor: cutoffs.reduce((sum, cutoff, index) => (cutoff > today ? sum + amount(index + 1) : sum), 0),
    });
  }
  return plans;
}

/** Deuda a meses que todavía no se cobra, por tarjeta. */
export function deferredByCard(plans: readonly InstallmentPlan[]): Record<string, number> {
  const deferred: Record<string, number> = {};
  for (const plan of plans) deferred[plan.account.id] = (deferred[plan.account.id] ?? 0) + plan.deferredMinor;
  return deferred;
}
