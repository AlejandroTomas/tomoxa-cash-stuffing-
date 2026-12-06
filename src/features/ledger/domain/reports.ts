import { addMonths, format } from "date-fns";
import { parseLocalDate, toLocalIsoDate } from "@/utils/localDate";
import type { Movement } from "./types";

/**
 * Reportes: en qué se va el dinero. Solo leen movimientos (los cancelados y las
 * cancelaciones no cuentan). Una compra a meses cuenta completa el día de la
 * compra: es lo que se gastó, aunque se pague por mensualidades.
 */

type Reversed = Readonly<Record<string, string>>;

const alive = (movement: Movement, reversed: Reversed) => movement.kind !== "reversal" && !reversed[movement.id];

export const isSpending = (movement: Movement, reversed: Reversed) => movement.kind === "expense" && alive(movement, reversed);
export const isIncome = (movement: Movement, reversed: Reversed) => movement.kind === "income" && alive(movement, reversed);

/** "2026-11-13" → "2026-11". */
export const monthOf = (date: string) => date.slice(0, 7);

/** Primer y último día de un mes "YYYY-MM". */
export function monthRange(month: string): { start: string; end: string } {
  const [year, monthIndex] = month.split("-").map(Number);
  return { start: toLocalIsoDate(new Date(year, monthIndex - 1, 1)), end: toLocalIsoDate(new Date(year, monthIndex, 0)) };
}

/** Los últimos `count` meses hasta el de `today` (el más viejo primero). */
export function lastMonths(today: string, count: number): string[] {
  const base = parseLocalDate(`${monthOf(today)}-01`);
  return Array.from({ length: count }, (_, index) => format(addMonths(base, index - count + 1), "yyyy-MM"));
}

/** El mes anterior a "YYYY-MM". */
export const previousMonth = (month: string) => format(addMonths(parseLocalDate(`${month}-01`), -1), "yyyy-MM");

const monthFormat = new Intl.DateTimeFormat("es-MX", { month: "short" });
const longMonthFormat = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric" });
/** "2026-11" → "nov". */
export const shortMonthLabel = (month: string) => monthFormat.format(parseLocalDate(`${month}-01`)).replace(/\./g, "");
/** "2026-11" → "noviembre de 2026" (con `capital`: "Noviembre de 2026"). */
export function monthLabel(month: string, capital = false): string {
  const label = longMonthFormat.format(parseLocalDate(`${month}-01`));
  return capital ? label.charAt(0).toLocaleUpperCase("es") + label.slice(1) : label;
}

export interface MonthTotals {
  month: string;
  incomeMinor: number;
  expenseMinor: number;
  /** Ingresos − gastos. */
  netMinor: number;
}

/** Ingresos y gastos de cada mes pedido. */
export function monthlyTotals(movements: readonly Movement[], reversed: Reversed, months: readonly string[]): MonthTotals[] {
  const totals = new Map(months.map((month) => [month, { month, incomeMinor: 0, expenseMinor: 0, netMinor: 0 }]));
  for (const movement of movements) {
    const row = totals.get(monthOf(movement.date));
    if (!row) continue;
    if (isIncome(movement, reversed)) row.incomeMinor += movement.amountMinor;
    else if (isSpending(movement, reversed)) row.expenseMinor += movement.amountMinor;
  }
  return months.map((month) => {
    const row = totals.get(month) ?? { month, incomeMinor: 0, expenseMinor: 0, netMinor: 0 };
    return { ...row, netMinor: row.incomeMinor - row.expenseMinor };
  });
}

export interface CategoryTotal {
  categoryId: string;
  amountMinor: number;
  count: number;
}

/** Gasto por categoría entre dos fechas (inclusive), del mayor al menor. */
export function spendingByCategoryList(movements: readonly Movement[], reversed: Reversed, start: string, end: string): CategoryTotal[] {
  const byCategory = new Map<string, CategoryTotal>();
  for (const movement of movements) {
    if (!isSpending(movement, reversed) || movement.date < start || movement.date > end || !movement.categoryId) continue;
    const row = byCategory.get(movement.categoryId) ?? { categoryId: movement.categoryId, amountMinor: 0, count: 0 };
    row.amountMinor += movement.amountMinor;
    row.count += 1;
    byCategory.set(movement.categoryId, row);
  }
  return [...byCategory.values()].sort((a, b) => b.amountMinor - a.amountMinor);
}

export interface CategoryComparison {
  categoryId: string;
  currentMinor: number;
  previousMinor: number;
  /** Variación contra el mes anterior (null si el anterior fue 0). */
  changeRatio: number | null;
}

/** Gasto de cada categoría este mes contra el mes anterior. */
export function compareMonths(movements: readonly Movement[], reversed: Reversed, month: string): CategoryComparison[] {
  const current = monthRange(month);
  const before = monthRange(previousMonth(month));
  const now = new Map(spendingByCategoryList(movements, reversed, current.start, current.end).map((row) => [row.categoryId, row.amountMinor]));
  const then = new Map(spendingByCategoryList(movements, reversed, before.start, before.end).map((row) => [row.categoryId, row.amountMinor]));
  return [...new Set([...now.keys(), ...then.keys()])]
    .map((categoryId) => {
      const currentMinor = now.get(categoryId) ?? 0;
      const previousMinor = then.get(categoryId) ?? 0;
      return { categoryId, currentMinor, previousMinor, changeRatio: previousMinor ? (currentMinor - previousMinor) / previousMinor : null };
    })
    .sort((a, b) => b.currentMinor - a.currentMinor);
}

export interface DaySpending {
  amountMinor: number;
  count: number;
}

/** Gasto por día entre dos fechas (solo los días con gastos). */
export function dailySpending(movements: readonly Movement[], reversed: Reversed, start: string, end: string): Record<string, DaySpending> {
  const days: Record<string, DaySpending> = {};
  for (const movement of movements) {
    if (!isSpending(movement, reversed) || movement.date < start || movement.date > end) continue;
    const day = (days[movement.date] ??= { amountMinor: 0, count: 0 });
    day.amountMinor += movement.amountMinor;
    day.count += 1;
  }
  return days;
}

/** Palabras que los bancos agregan al nombre del comercio y no lo distinguen. */
const NOISE_WORDS = new Set(["com", "mx", "www", "net", "sa", "cv", "srl"]);

/** Concepto para agrupar: sin acentos, números, signos, mayúsculas ni "com/mx" ("NETFLIX.COM #123" → "netflix"). */
export function normalizeConcept(concept: string): string {
  return concept
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-zñ ]+/g, " ")
    .split(" ")
    .filter((word) => word && !NOISE_WORDS.has(word))
    .join(" ");
}

/** Tope de un "gasto hormiga" (centavos): compras chicas que se repiten. */
export const SMALL_EXPENSE_MAX_MINOR = 15000;

export interface SmallExpenses {
  count: number;
  totalMinor: number;
  /** Parte del gasto total del periodo (0–1). */
  share: number;
  /** Los conceptos que más suman. */
  top: { concept: string; count: number; totalMinor: number }[];
}

/** Gastos hormiga: compras de hasta `maxMinor` entre dos fechas. */
export function smallExpenses(movements: readonly Movement[], reversed: Reversed, start: string, end: string, maxMinor = SMALL_EXPENSE_MAX_MINOR): SmallExpenses {
  let count = 0;
  let totalMinor = 0;
  let allMinor = 0;
  const groups = new Map<string, { concept: string; count: number; totalMinor: number }>();
  for (const movement of movements) {
    if (!isSpending(movement, reversed) || movement.date < start || movement.date > end) continue;
    allMinor += movement.amountMinor;
    if (movement.amountMinor > maxMinor) continue;
    count += 1;
    totalMinor += movement.amountMinor;
    const key = normalizeConcept(movement.concept) || movement.concept;
    const group = groups.get(key) ?? { concept: movement.concept.trim(), count: 0, totalMinor: 0 };
    group.count += 1;
    group.totalMinor += movement.amountMinor;
    groups.set(key, group);
  }
  const top = [...groups.values()].sort((a, b) => b.totalMinor - a.totalMinor).slice(0, 5);
  return { count, totalMinor, share: allMinor ? totalMinor / allMinor : 0, top };
}

/** Gasto por quien lo registró (libro compartido). Los movimientos sin autor van en "". */
export function spendingByAuthor(movements: readonly Movement[], reversed: Reversed, start: string, end: string): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const movement of movements) {
    if (!isSpending(movement, reversed) || movement.date < start || movement.date > end) continue;
    const author = movement.createdBy ?? "";
    totals[author] = (totals[author] ?? 0) + movement.amountMinor;
  }
  return totals;
}
