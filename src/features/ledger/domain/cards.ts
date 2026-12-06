import { differenceInCalendarDays } from "date-fns";
import { parseLocalDate } from "@/utils/localDate";
import { isInstallmentPurchase, type Balances } from "./balances";
import { billedThrough, deferredByCard, installmentPlans, type InstallmentPlan } from "./installments";
import { lastCutoffOnOrBefore, statementPeriodFor } from "./statement";
import { checkSchedule } from "./schedules";
import type { Account, CardSettings, Category, LedgerSettings, Movement, RecurringIncome } from "./types";

/** Situación de una tarjeta para mostrar y para proponer el pago. */
export interface CardSummary {
  account: Account & { card: CardSettings };
  /** Cuenta de débito con la que se paga (donde se reserva). */
  payFrom: Account | undefined;
  /** Lo que se debe (todo, incluidas mensualidades futuras). */
  debt: number;
  /** Lo que ya se reserva en el débito: la deuda menos lo que todavía no se cobra a meses. */
  reserved: number;
  /** Mensualidades a meses que todavía no se cobran. */
  deferred: number;
  /** Próximo corte (o hoy, si hoy es día de corte). */
  nextCutoff: string;
  /** Estado de cuenta del último corte: lo que hay que pagar y hasta cuándo para no generar intereses. */
  statement: CardStatement;
  /** Compras a meses vigentes de esta tarjeta. */
  plans: InstallmentPlan[];
}

export interface CardStatement {
  cutoff: string;
  due: string;
  /** Compras hasta el corte menos lo ya pagado (centavos; 0 = ya está cubierto). */
  amount: number;
  /** Días que faltan para la fecha límite (negativo si ya pasó). */
  daysLeft: number;
}

/** Días antes de la fecha límite en que se avisa del pago pendiente. */
export const PAYMENT_REMINDER_DAYS = 5;

/** El pago se avisa si queda algo por pagar y la fecha límite está cerca (o ya pasó). */
export const paymentDueSoon = (statement: CardStatement) => statement.amount > 0 && statement.daysLeft <= PAYMENT_REMINDER_DAYS;

/**
 * Estado de cuenta del último corte. Los movimientos cancelados no cuentan; los
 * pagos cuentan hasta hoy (los anteriores al corte ya bajaron la deuda del corte).
 * Los ajustes de cuadrar también: hacia abajo como pago, hacia arriba como cargo.
 * De una compra a meses solo cuentan las mensualidades cobradas hasta el corte.
 */
export function cardStatement(account: Account & { card: CardSettings }, movements: readonly Movement[], reversed: Readonly<Record<string, string>>, today: string): CardStatement {
  const cutoff = lastCutoffOnOrBefore(today, account.card.cutoffDay);
  const { due } = statementPeriodFor(cutoff, account.card.cutoffDay, account.card.paymentDays);
  let charges = 0;
  let payments = 0;
  for (const movement of movements) {
    if (movement.kind === "reversal" || reversed[movement.id]) continue;
    if (movement.kind === "expense" && movement.accountId === account.id && isInstallmentPurchase(movement)) charges += billedThrough(movement, account.card.cutoffDay, cutoff);
    else if (movement.kind === "expense" && movement.accountId === account.id && movement.date <= cutoff) charges += movement.amountMinor;
    if (movement.kind === "cardPayment" && movement.toAccountId === account.id && movement.date <= today) payments += movement.amountMinor;
    // Cuadrar: debías más cuenta como cargo del corte; debías menos, como un pago.
    if (movement.kind === "adjustment" && movement.accountId === account.id) {
      if (movement.direction === "down" && movement.date <= today) payments += movement.amountMinor;
      else if (movement.direction === "up" && movement.date <= cutoff) charges += movement.amountMinor;
    }
  }
  return { cutoff, due, amount: Math.max(0, charges - payments), daysLeft: differenceInCalendarDays(parseLocalDate(due), parseLocalDate(today)) };
}

const isCard = (account: Account): account is Account & { card: CardSettings } => account.kind === "credit" && Boolean(account.card);

/** Resumen de cada tarjeta activa. */
export function cardSummaries(accounts: readonly Account[], balances: Balances, movements: readonly Movement[], today: string): CardSummary[] {
  const plans = installmentPlans(accounts, movements, balances.reversed, today);
  const deferred = deferredByCard(plans);
  return accounts
    .filter(isCard)
    .filter((account) => !account.archived || (balances.debt[account.id] ?? 0) !== 0)
    .map((account) => {
      const debt = balances.debt[account.id] ?? 0;
      const cardDeferred = deferred[account.id] ?? 0;
      return {
        account,
        payFrom: accounts.find((candidate) => candidate.id === account.card.payFromAccountId),
        debt,
        reserved: Math.max(0, debt - cardDeferred),
        deferred: cardDeferred,
        nextCutoff: statementPeriodFor(today, account.card.cutoffDay, account.card.paymentDays).cutoff,
        statement: cardStatement(account, movements, balances.reversed, today),
        plans: plans.filter((plan) => plan.account.id === account.id),
      };
    });
}

export interface SettingsIssue {
  field: string;
  message: string;
}

export function checkCardSettings(card: Pick<CardSettings, "cutoffDay" | "paymentDays">): SettingsIssue | null {
  if (!Number.isInteger(card.cutoffDay) || card.cutoffDay < 1 || card.cutoffDay > 31) return { field: "cutoffDay", message: "El día de corte va del 1 al 31." };
  if (!Number.isInteger(card.paymentDays) || card.paymentDays < 1 || card.paymentDays > 60) return { field: "paymentDays", message: "Los días para pagar van de 1 a 60." };
  return null;
}

/** Ingresos recurrentes y pagos programados contra las cuentas y categorías actuales. */
export function checkSettings(settings: LedgerSettings, accounts: readonly Account[], categories: readonly Category[]): SettingsIssue | null {
  if (settings.weekStartsOn !== 0 && settings.weekStartsOn !== 1) return { field: "weekStartsOn", message: "La semana empieza en domingo o en lunes." };
  for (const [index, income] of settings.recurringIncome.entries()) {
    if (!income.label.trim() || income.label.trim().length > 40) return { field: `recurringIncome.${index}.label`, message: "Ponle un nombre al ingreso (máximo 40 caracteres)." };
    if (!Number.isInteger(income.weekday) || income.weekday < 0 || income.weekday > 6) return { field: `recurringIncome.${index}.weekday`, message: "Elige un día de la semana." };
    const account = accounts.find((candidate) => candidate.id === income.accountId);
    if (!account || account.archived || account.kind === "credit") return { field: `recurringIncome.${index}.accountId`, message: "Elige débito o efectivo." };
  }
  if (new Set(settings.scheduled.map((schedule) => schedule.id)).size !== settings.scheduled.length) return { field: "scheduled", message: "Hay pagos programados repetidos." };
  for (const [index, schedule] of settings.scheduled.entries()) {
    const issue = checkSchedule(schedule, accounts, categories);
    if (issue) return { field: `scheduled.${index}.${issue.field}`, message: `${schedule.label.trim() || "Pago programado"}: ${issue.message}` };
  }
  return null;
}

/** Ingresos recurrentes que tocan ese día de la semana (para proponerlos al registrar). */
export function incomesDueOn(settings: LedgerSettings, weekday: number): RecurringIncome[] {
  return settings.recurringIncome.filter((income) => income.weekday === weekday);
}
