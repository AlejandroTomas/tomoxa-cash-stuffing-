import { addDays } from "date-fns";
import { parseLocalDate, toLocalIsoDate } from "@/utils/localDate";
import type { Account, AccountKind, BudgetPeriod, Category, CategoryBudget, LedgerSettings, Movement } from "./types";

/**
 * Topes de gasto por categoría y la cuenta de la semana. El tope es una
 * métrica: cuenta todo lo que se gastó en la categoría (con efectivo, débito o
 * tarjeta) y avisa si te pasaste. No aparta ni bloquea nada.
 */

/** Tope máximo (centavos): $10,000,000. */
export const BUDGET_MAX_MINOR = 1_000_000_000;

export const BUDGET_PERIODS: readonly BudgetPeriod[] = ["week", "fortnight", "month"];
export const BUDGET_PERIOD_LABELS: Record<BudgetPeriod, string> = { week: "semana", fortnight: "quincena", month: "mes" };
/** "semanal", "quincenal", "mensual". */
export const BUDGET_PERIOD_ADJECTIVES: Record<BudgetPeriod, string> = { week: "semanal", fortnight: "quincenal", month: "mensual" };
/** "esta semana", "esta quincena", "este mes". */
export const BUDGET_PERIOD_CURRENT: Record<BudgetPeriod, string> = { week: "esta semana", fortnight: "esta quincena", month: "este mes" };

type Reversed = Readonly<Record<string, string>>;

/** Un gasto vivo (no cancelado). Una compra a meses cuenta completa el día de la compra. */
export const isLiveExpense = (movement: Movement, reversed: Reversed) => movement.kind === "expense" && !reversed[movement.id];

/** Primer y último día (incluidos) del periodo que contiene `date`. */
export function budgetRange(date: string, period: BudgetPeriod, weekStartsOn: LedgerSettings["weekStartsOn"]): { start: string; end: string } {
  const day = parseLocalDate(date);
  if (period === "month") {
    return { start: toLocalIsoDate(new Date(day.getFullYear(), day.getMonth(), 1)), end: toLocalIsoDate(new Date(day.getFullYear(), day.getMonth() + 1, 0)) };
  }
  if (period === "fortnight") {
    // Quincena: del 1 al 15 y del 16 al último día del mes.
    const first = day.getDate() <= 15;
    return {
      start: toLocalIsoDate(new Date(day.getFullYear(), day.getMonth(), first ? 1 : 16)),
      end: toLocalIsoDate(first ? new Date(day.getFullYear(), day.getMonth(), 15) : new Date(day.getFullYear(), day.getMonth() + 1, 0)),
    };
  }
  const back = (day.getDay() - weekStartsOn + 7) % 7;
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() - back);
  return { start: toLocalIsoDate(start), end: toLocalIsoDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)) };
}

/** El periodo anterior al que contiene `date`. */
export function previousRange(date: string, period: BudgetPeriod, weekStartsOn: LedgerSettings["weekStartsOn"]): { start: string; end: string } {
  const { start } = budgetRange(date, period, weekStartsOn);
  return budgetRange(toLocalIsoDate(addDays(parseLocalDate(start), -1)), period, weekStartsOn);
}

/** Un tope válido: monto entero positivo hasta el máximo y periodo conocido. */
export const isValidBudget = (budget: CategoryBudget) =>
  Number.isInteger(budget.amountMinor) && budget.amountMinor > 0 && budget.amountMinor <= BUDGET_MAX_MINOR && BUDGET_PERIODS.includes(budget.period);

/** Gastado por forma de pago (centavos). */
export type ByMethod = Record<AccountKind, number>;

export const emptyByMethod = (): ByMethod => ({ cash: 0, debit: 0, credit: 0 });

export interface CategorySpending {
  categoryId: string;
  spentMinor: number;
  byMethod: ByMethod;
  count: number;
}

/** Gasto de cada categoría entre dos fechas (inclusive), con la forma de pago. */
export function spendingByCategory(movements: readonly Movement[], reversed: Reversed, accounts: readonly Account[], start: string, end: string): Map<string, CategorySpending> {
  const kinds = new Map(accounts.map((account) => [account.id, account.kind]));
  const result = new Map<string, CategorySpending>();
  for (const movement of movements) {
    if (!isLiveExpense(movement, reversed) || movement.date < start || movement.date > end || !movement.categoryId) continue;
    const row = result.get(movement.categoryId) ?? { categoryId: movement.categoryId, spentMinor: 0, byMethod: emptyByMethod(), count: 0 };
    row.spentMinor += movement.amountMinor;
    row.byMethod[kinds.get(movement.accountId ?? "") ?? "debit"] += movement.amountMinor;
    row.count += 1;
    result.set(movement.categoryId, row);
  }
  return result;
}

export interface BudgetStatus {
  category: Category;
  budget: CategoryBudget;
  start: string;
  end: string;
  spentMinor: number;
  byMethod: ByMethod;
  /** Lo que queda antes del tope; negativo = te pasaste. */
  remainingMinor: number;
  /** Gastado / tope (puede pasar de 1). */
  ratio: number;
}

/** Cómo va el tope de cada categoría activa que lo tiene, en su periodo actual. */
export function budgetStatuses(categories: readonly Category[], movements: readonly Movement[], reversed: Reversed, accounts: readonly Account[], today: string, weekStartsOn: LedgerSettings["weekStartsOn"]): BudgetStatus[] {
  const ranges = new Map<BudgetPeriod, { start: string; end: string; spending: Map<string, CategorySpending> }>();
  const statuses: BudgetStatus[] = [];
  for (const category of categories) {
    if (category.archived || !category.budget) continue;
    const { period, amountMinor } = category.budget;
    let range = ranges.get(period);
    if (!range) {
      const { start, end } = budgetRange(today, period, weekStartsOn);
      range = { start, end, spending: spendingByCategory(movements, reversed, accounts, start, end) };
      ranges.set(period, range);
    }
    const row = range.spending.get(category.id);
    const spentMinor = row?.spentMinor ?? 0;
    statuses.push({
      category,
      budget: category.budget,
      start: range.start,
      end: range.end,
      spentMinor,
      byMethod: row?.byMethod ?? emptyByMethod(),
      remainingMinor: amountMinor - spentMinor,
      ratio: spentMinor / amountMinor,
    });
  }
  return statuses;
}

/** En una frase: "Te quedan $450", "Llegaste a tu tope", "Te pasaste $300". */
export function budgetPhrase(status: Pick<BudgetStatus, "remainingMinor">, format: (minor: number) => string): { tone: "ok" | "near" | "over"; text: string } {
  if (status.remainingMinor < 0) return { tone: "over", text: `Te pasaste ${format(-status.remainingMinor)}` };
  if (status.remainingMinor === 0) return { tone: "near", text: "Llegaste a tu tope" };
  return { tone: "ok", text: `Te quedan ${format(status.remainingMinor)}` };
}

/** Lo que pasó en un periodo: cuánto se gastó (por categoría y por forma de pago) contra los topes. */
export interface PeriodSummary {
  start: string;
  end: string;
  spentMinor: number;
  incomeMinor: number;
  byMethod: ByMethod;
  /** Categorías con gasto o con tope de este periodo, de la que más gastó a la que menos. */
  categories: { category: Category; spentMinor: number; byMethod: ByMethod; budgetMinor: number | null; count: number }[];
  /** Suma de los topes de este tipo de periodo. */
  budgetMinor: number;
}

export function periodSummary(
  categories: readonly Category[],
  movements: readonly Movement[],
  reversed: Reversed,
  accounts: readonly Account[],
  range: { start: string; end: string },
  period: BudgetPeriod,
): PeriodSummary {
  const spending = spendingByCategory(movements, reversed, accounts, range.start, range.end);
  const byMethod = emptyByMethod();
  let spentMinor = 0;
  for (const row of spending.values()) {
    spentMinor += row.spentMinor;
    for (const kind of Object.keys(byMethod) as AccountKind[]) byMethod[kind] += row.byMethod[kind];
  }
  let incomeMinor = 0;
  for (const movement of movements) {
    if (movement.kind === "income" && !reversed[movement.id] && movement.date >= range.start && movement.date <= range.end) incomeMinor += movement.amountMinor;
  }
  const rows = categories
    .filter((category) => spending.has(category.id) || (!category.archived && category.budget?.period === period))
    .map((category) => {
      const row = spending.get(category.id);
      return {
        category,
        spentMinor: row?.spentMinor ?? 0,
        byMethod: row?.byMethod ?? emptyByMethod(),
        budgetMinor: category.budget?.period === period ? category.budget.amountMinor : null,
        count: row?.count ?? 0,
      };
    })
    .sort((a, b) => b.spentMinor - a.spentMinor || (b.budgetMinor ?? 0) - (a.budgetMinor ?? 0) || a.category.order - b.category.order);
  const budgetMinor = rows.reduce((sum, row) => sum + (row.budgetMinor ?? 0), 0);
  return { ...range, spentMinor, incomeMinor, byMethod, categories: rows, budgetMinor };
}

const dayFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
const short = (iso: string) => dayFormat.format(parseLocalDate(iso)).replace(/\./g, "");

/** "7 – 13 dic". */
export function rangeLabel({ start, end }: { start: string; end: string }): string {
  const [a, b] = [parseLocalDate(start), parseLocalDate(end)];
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${short(end)}`;
  return `${short(start)} – ${short(end)}`;
}
