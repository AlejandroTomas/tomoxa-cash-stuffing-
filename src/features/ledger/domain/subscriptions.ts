import { differenceInCalendarDays } from "date-fns";
import { parseLocalDate } from "@/utils/localDate";
import { normalizeConcept, isSpending } from "./reports";
import { advanceDate } from "./schedules";
import type { Movement, ScheduledPayment, ScheduleFrequency } from "./types";

/**
 * Detecta gastos que se repiten (suscripciones, servicios) en el historial
 * para proponer convertirlos en pagos programados. Solo sugiere: el usuario
 * decide.
 */

/** Días nominales de cada frecuencia. */
const NOMINAL_DAYS: [ScheduleFrequency, number][] = [
  ["weekly", 7],
  ["biweekly", 14],
  ["monthly", 30.4],
  ["bimonthly", 60.8],
  ["quarterly", 91.3],
  ["semiannual", 182.6],
  ["yearly", 365.2],
];

/** Qué tan lejos del nominal puede caer cada intervalo (fracción). */
const TOLERANCE = 0.2;

export interface RecurringSuggestion {
  /** Concepto normalizado (identifica el grupo). */
  key: string;
  label: string;
  amountMinor: number;
  /** El monto cambia más de 10 % entre cobros (luz, agua…). */
  variable: boolean;
  frequency: ScheduleFrequency;
  count: number;
  lastDate: string;
  nextDate: string;
  categoryId: string;
  accountId: string;
  /** Monto fijo y periodo mensual o mayor: parece suscripción. */
  looksLikeSubscription: boolean;
}

function classify(intervals: readonly number[]): ScheduleFrequency | null {
  const sorted = [...intervals].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const match = NOMINAL_DAYS.find(([, days]) => Math.abs(median - days) <= days * TOLERANCE);
  if (!match) return null;
  const [frequency, days] = match;
  return intervals.every((interval) => Math.abs(interval - days) <= days * TOLERANCE) ? frequency : null;
}

const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/**
 * Grupos de gastos con el mismo concepto que se repiten a intervalos regulares,
 * vigentes (el último no es más viejo que dos periodos) y que todavía no son un
 * pago programado.
 */
export function detectRecurring(
  movements: readonly Movement[],
  reversed: Readonly<Record<string, string>>,
  schedules: readonly ScheduledPayment[],
  today: string,
): RecurringSuggestion[] {
  const scheduledKeys = new Set(schedules.map((schedule) => normalizeConcept(schedule.label)));
  const scheduledIds = new Set(schedules.map((schedule) => schedule.id));
  const groups = new Map<string, Movement[]>();
  for (const movement of movements) {
    if (!isSpending(movement, reversed) || movement.splitId || (movement.installments ?? 1) > 1) continue;
    if (movement.scheduleId && scheduledIds.has(movement.scheduleId)) continue;
    const key = normalizeConcept(movement.concept);
    if (key.length < 3 || scheduledKeys.has(key)) continue;
    groups.set(key, [...(groups.get(key) ?? []), movement]);
  }

  const suggestions: RecurringSuggestion[] = [];
  for (const [key, group] of groups) {
    // Un cobro por fecha (si se registró dos veces el mismo día, cuenta una).
    const byDate = new Map<string, Movement>();
    for (const movement of [...group].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))) byDate.set(movement.date, movement);
    const occurrences = [...byDate.values()];
    if (occurrences.length < 2) continue;
    const intervals = occurrences.slice(1).map((movement, index) => differenceInCalendarDays(parseLocalDate(movement.date), parseLocalDate(occurrences[index].date)));
    const frequency = classify(intervals);
    if (!frequency) continue;
    const last = occurrences[occurrences.length - 1];
    const period = NOMINAL_DAYS.find(([candidate]) => candidate === frequency)?.[1] ?? 30;
    if (differenceInCalendarDays(parseLocalDate(today), parseLocalDate(last.date)) > period * 2) continue;
    const amounts = occurrences.map((movement) => movement.amountMinor);
    const variable = Math.max(...amounts) > Math.min(...amounts) * 1.1;
    let nextDate = advanceDate(last.date, frequency);
    while (nextDate < today) nextDate = advanceDate(nextDate, frequency);
    suggestions.push({
      key,
      label: last.concept.trim(),
      amountMinor: variable ? median(amounts) : last.amountMinor,
      variable,
      frequency,
      count: occurrences.length,
      lastDate: last.date,
      nextDate,
      categoryId: last.categoryId ?? "",
      accountId: last.accountId ?? "",
      looksLikeSubscription: !variable && period >= 28,
    });
  }
  return suggestions.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
