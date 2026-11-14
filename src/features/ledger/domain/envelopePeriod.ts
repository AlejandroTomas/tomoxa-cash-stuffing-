import { differenceInCalendarDays } from "date-fns";
import { parseLocalDate } from "@/utils/localDate";
import { effectsOf } from "./balances";
import { budgetRange, countsAsSpending } from "./budget";
import type { Account, BudgetPeriod, LedgerSettings, Movement } from "./types";

/**
 * La cuenta de un sobre en un periodo (semana, quincena o mes), como el
 * efectivo de un sobre de verdad:
 *
 *   venías con + apartaste − pasaste a otros sobres − gastaste − pagaste tarjeta = te queda
 *
 * "Te queda" es siempre el saldo del sobre: la única cifra que dice cuánto
 * puedes gastar. Los movimientos cancelados (y su cancelación) no cuentan en
 * ningún lado, así que la cuenta siempre cuadra con el saldo.
 */
export interface EnvelopePeriodSummary {
  period: BudgetPeriod;
  start: string;
  end: string;
  /** Saldo con el que empezó el periodo. */
  openingMinor: number;
  /** Lo que entró: apartados, ingresos y reservas de compras con tarjeta. */
  inMinor: number;
  /** De `inMinor`, lo que entró solo por compras con tarjeta (en el sobre de reserva). */
  purchasesMinor: number;
  /** Lo que se pasó a otros sobres. */
  movedOutMinor: number;
  /** Gastos y mensualidades apartadas para la tarjeta. */
  spentMinor: number;
  /** Pagos de tarjeta hechos con la reserva (no son gasto nuevo: el gasto se contó al comprar). */
  paidMinor: number;
  /** El saldo de hoy. */
  closingMinor: number;
  /** Días que faltan del periodo, contando hoy. */
  daysLeft: number;
  /** Lo que toca por día para que alcance (solo si hay saldo). */
  perDayMinor: number | null;
}

interface PeriodContext {
  movements: readonly Movement[];
  reversed: Readonly<Record<string, string>>;
  accounts: readonly Account[];
  today: string;
  weekStartsOn: LedgerSettings["weekStartsOn"];
}

/** La cuenta del periodo de `period` que contiene hoy, para un sobre. */
export function envelopePeriodSummary(envelopeId: string, period: BudgetPeriod, { movements, reversed, accounts, today, weekStartsOn }: PeriodContext): EnvelopePeriodSummary {
  const { start, end } = budgetRange(today, period, weekStartsOn);
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  let openingMinor = 0;
  let inMinor = 0;
  let purchasesMinor = 0;
  let movedOutMinor = 0;
  let spentMinor = 0;
  let paidMinor = 0;
  for (const movement of movements) {
    if (movement.kind === "reversal" || reversed[movement.id]) continue;
    for (const effect of effectsOf(movement, accountsById)) {
      if (effect.target !== "envelope" || effect.id !== envelopeId) continue;
      if (movement.date < start) openingMinor += effect.delta;
      else if (effect.delta > 0) {
        inMinor += effect.delta;
        if (movement.kind === "expense") purchasesMinor += effect.delta;
      }
      else if (movement.kind === "cardPayment") paidMinor -= effect.delta;
      else if (movement.kind === "assignment" && !countsAsSpending(movement)) movedOutMinor -= effect.delta;
      else spentMinor -= effect.delta;
    }
  }
  const closingMinor = openingMinor + inMinor - movedOutMinor - spentMinor - paidMinor;
  const daysLeft = Math.max(1, differenceInCalendarDays(parseLocalDate(end), parseLocalDate(today)) + 1);
  return {
    period,
    start,
    end,
    openingMinor,
    inMinor,
    purchasesMinor,
    movedOutMinor,
    spentMinor,
    paidMinor,
    closingMinor,
    daysLeft,
    perDayMinor: closingMinor > 0 ? Math.floor(closingMinor / daysLeft) : null,
  };
}
