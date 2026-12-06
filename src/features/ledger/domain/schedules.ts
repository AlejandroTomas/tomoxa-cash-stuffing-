import { addDays, addMonths, addWeeks, differenceInCalendarDays } from "date-fns";
import { parseLocalDate, toLocalIsoDate } from "@/utils/localDate";
import { formatMinor } from "./money";
import type { Account, Category, ScheduledPayment, ScheduleFrequency } from "./types";
import { CONCEPT_MAX, type MovementDraft } from "./validation";

/**
 * Pagos programados (renta, luz, suscripciones): cuándo tocan, qué hay por
 * confirmar y cuánto cuestan al mes. No se registran solos: el usuario los
 * confirma (con el monto real si varía) u omite esa vez.
 */

export const FREQUENCY_LABELS: Record<ScheduleFrequency, string> = {
  weekly: "Cada semana",
  biweekly: "Cada 2 semanas",
  monthly: "Cada mes",
  bimonthly: "Cada 2 meses",
  quarterly: "Cada 3 meses",
  semiannual: "Cada 6 meses",
  yearly: "Cada año",
};

export const FREQUENCIES = Object.keys(FREQUENCY_LABELS) as ScheduleFrequency[];

/** Veces por año de cada frecuencia (para el costo mensual). */
const PER_YEAR: Record<ScheduleFrequency, number> = { weekly: 52, biweekly: 26, monthly: 12, bimonthly: 6, quarterly: 4, semiannual: 2, yearly: 1 };

export const SCHEDULE_LABEL_MAX = 40;
export const REMIND_DAYS_MAX = 30;

/** La fecha siguiente a `date`. Los meses cortos recortan el día (31 → 30). */
export function advanceDate(date: string, frequency: ScheduleFrequency): string {
  const day = parseLocalDate(date);
  switch (frequency) {
    case "weekly":
      return toLocalIsoDate(addWeeks(day, 1));
    case "biweekly":
      return toLocalIsoDate(addWeeks(day, 2));
    case "monthly":
      return toLocalIsoDate(addMonths(day, 1));
    case "bimonthly":
      return toLocalIsoDate(addMonths(day, 2));
    case "quarterly":
      return toLocalIsoDate(addMonths(day, 3));
    case "semiannual":
      return toLocalIsoDate(addMonths(day, 6));
    case "yearly":
      return toLocalIsoDate(addMonths(day, 12));
  }
}

/** Costo aproximado por mes (centavos), para sumar suscripciones de distinta frecuencia. */
export const monthlyCost = (schedule: Pick<ScheduledPayment, "amountMinor" | "frequency">) => Math.round((schedule.amountMinor * PER_YEAR[schedule.frequency]) / 12);

export type ScheduleState = "due" | "soon" | "later";

export interface ScheduleStatus {
  schedule: ScheduledPayment;
  /** Días para `nextDate` (negativo = ya pasó). */
  daysLeft: number;
  /** due = ya tocó (por confirmar) · soon = dentro de su aviso · later = después. */
  state: ScheduleState;
}

export function scheduleStatus(schedule: ScheduledPayment, today: string): ScheduleStatus {
  const daysLeft = differenceInCalendarDays(parseLocalDate(schedule.nextDate), parseLocalDate(today));
  const state: ScheduleState = daysLeft <= 0 ? "due" : daysLeft <= schedule.remindDaysBefore ? "soon" : "later";
  return { schedule, daysLeft, state };
}

/** Todos con su estado, del más próximo al más lejano. */
export function scheduleStatuses(schedules: readonly ScheduledPayment[], today: string): ScheduleStatus[] {
  return schedules.map((schedule) => scheduleStatus(schedule, today)).sort((a, b) => a.daysLeft - b.daysLeft || a.schedule.label.localeCompare(b.schedule.label));
}

/** Fechas en que toca un pago entre `from` y `to` (inclusive), empezando por su `nextDate`. */
export function occurrencesBetween(schedule: ScheduledPayment, from: string, to: string, limit = 60): string[] {
  const dates: string[] = [];
  let date = schedule.nextDate;
  for (let index = 0; index < limit && date <= to; index++) {
    if (date >= from) dates.push(date);
    date = advanceDate(date, schedule.frequency);
  }
  return dates;
}

/** El gasto que registra un pago programado al confirmarlo. */
export function scheduleDraft(schedule: ScheduledPayment, { date, amountMinor }: { date: string; amountMinor: number }): MovementDraft {
  return {
    kind: "expense",
    date,
    concept: schedule.label.trim().slice(0, CONCEPT_MAX),
    amountMinor,
    accountId: schedule.accountId,
    categoryId: schedule.categoryId,
    scheduleId: schedule.id,
  };
}

export interface ScheduleIssue {
  field: string;
  message: string;
}

/** Reglas de un pago programado contra las cuentas y categorías actuales. */
export function checkSchedule(schedule: ScheduledPayment, accounts: readonly Account[], categories: readonly Category[]): ScheduleIssue | null {
  const label = schedule.label.trim();
  if (!label || label.length > SCHEDULE_LABEL_MAX) return { field: "label", message: `Ponle un nombre (máximo ${SCHEDULE_LABEL_MAX} caracteres).` };
  if (!Number.isInteger(schedule.amountMinor) || schedule.amountMinor <= 0) return { field: "amountMinor", message: "Escribe un monto mayor que cero." };
  if (!FREQUENCIES.includes(schedule.frequency)) return { field: "frequency", message: "Elige cada cuánto se paga." };
  try {
    parseLocalDate(schedule.nextDate);
  } catch {
    return { field: "nextDate", message: "Elige la próxima fecha." };
  }
  const account = accounts.find((candidate) => candidate.id === schedule.accountId);
  if (!account || account.archived) return { field: "accountId", message: "Elige con qué se paga." };
  const category = categories.find((candidate) => candidate.id === schedule.categoryId);
  if (!category || category.archived) return { field: "categoryId", message: "Elige la categoría." };
  if (!Number.isInteger(schedule.remindDaysBefore) || schedule.remindDaysBefore < 0 || schedule.remindDaysBefore > REMIND_DAYS_MAX) {
    return { field: "remindDaysBefore", message: `El aviso va de 0 a ${REMIND_DAYS_MAX} días antes.` };
  }
  return null;
}

/** Un pago nuevo con valores razonables (la interfaz lo completa). */
export function newSchedule(id: string, today: string, defaults: Partial<ScheduledPayment> = {}): ScheduledPayment {
  return {
    id,
    label: "",
    amountMinor: 0,
    variable: false,
    categoryId: "",
    accountId: "",
    frequency: "monthly",
    nextDate: toLocalIsoDate(addDays(parseLocalDate(today), 1)),
    subscription: false,
    remindDaysBefore: 3,
    ...defaults,
  };
}

const dayFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
const day = (iso: string) => dayFormat.format(parseLocalDate(iso)).replace(/\./g, "");

/** Avisos de pagos programados: los que ya tocan y los que están dentro de sus días de aviso. */
export function scheduleReminders(schedules: readonly ScheduledPayment[], today: string): { key: string; title: string; body: string }[] {
  return scheduleStatuses(schedules, today)
    .filter((status) => status.state !== "later")
    .map(({ schedule, daysLeft }) => ({
      key: `schedule:${schedule.id}:${schedule.nextDate}:${today}`,
      title: daysLeft <= 0 ? `Por confirmar: ${schedule.label}` : `${schedule.label} ${daysLeft === 1 ? "mañana" : `el ${day(schedule.nextDate)}`}`,
      body: `${schedule.variable ? "Aprox. " : ""}${formatMinor(schedule.amountMinor)}${schedule.subscription ? " · suscripción" : ""}. Confírmalo en Programados cuando lo pagues.`,
    }));
}
