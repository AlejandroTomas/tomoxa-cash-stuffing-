/**
 * Libro de movimientos: tipos del dominio. Montos siempre en centavos (enteros
 * positivos) y fechas locales "YYYY-MM-DD" (ver `@/utils/localDate`).
 */

/** Dónde está físicamente el dinero (o la deuda). */
export type AccountKind = "debit" | "cash" | "credit";

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  archived: boolean;
  /** Solo tarjetas de crédito. */
  card?: CardSettings;
}

export interface CardSettings {
  /** Día del mes del corte (1–31; en meses más cortos cae el último día). */
  cutoffDay: number;
  /** Días después del corte para pagar sin intereses. */
  paymentDays: number;
  /** Sobre donde se reserva lo que se gasta con esta tarjeta. */
  reserveEnvelopeId: string;
}

export type EnvelopeIcon = "wallet" | "card" | "piggy" | "banknote" | "calendar" | "chart";

/** Semana, quincena (del 1 al 15 y del 16 a fin de mes) o mes. */
export type BudgetPeriod = "week" | "fortnight" | "month";

/** Meta del sobre: cuánto apartar (y gastar) por semana, quincena o mes. */
export interface EnvelopeBudget {
  amountMinor: number;
  period: BudgetPeriod;
}

/** Para qué está apartado el dinero. */
export interface Envelope {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: EnvelopeIcon;
  /** Posición en la carpeta (menor = más atrás/arriba). */
  order: number;
  /** Archivado: no aparece en la carpeta; su historial se conserva. */
  archived: boolean;
  /** Presupuesto del sobre (opcional). */
  budget?: EnvelopeBudget;
}

export type MovementKind = "income" | "expense" | "assignment" | "accountTransfer" | "cardPayment" | "reversal";

/**
 * Registro inmutable. Para corregir se crea un `reversal` que lo cancela.
 * Qué campos usa cada tipo:
 * - income:          accountId (débito/efectivo) → envelopeId
 * - expense:         accountId (cualquiera) ← envelopeId; con crédito usa reserveEnvelopeId
 * - assignment:      envelopeId → toEnvelopeId
 * - accountTransfer: accountId → toAccountId (débito/efectivo)
 * - cardPayment:     accountId (débito/efectivo) → toAccountId (crédito); consume reserveEnvelopeId
 * - reversal:        reversalOf
 *
 * Extras opcionales:
 * - splitId:      partes de un mismo gasto pagado con varias formas (se cancelan juntas)
 * - installments: compra con tarjeta a meses sin intereses (solo sube la deuda; el
 *                 sobre paga cada mensualidad con un `assignment` a la reserva)
 * - installmentOf / installmentNumber: ese `assignment` que aparta la mensualidad n
 */
export interface Movement {
  id: string;
  kind: MovementKind;
  date: string;
  /** Instante de registro (ISO); desempata el orden dentro de un mismo día. */
  createdAt: string;
  amountMinor: number;
  concept: string;
  accountId?: string;
  toAccountId?: string;
  envelopeId?: string;
  toEnvelopeId?: string;
  reserveEnvelopeId?: string;
  reversalOf?: string;
  splitId?: string;
  installments?: number;
  installmentOf?: string;
  installmentNumber?: number;
  /** Usuario que lo registró (libro compartido). Los movimientos viejos no lo tienen. */
  createdBy?: string;
  /** Pago programado del que salió (al confirmarlo). */
  scheduleId?: string;
}

/** Datos del libro que hacen falta para calcular saldos y validar. */
export interface LedgerSnapshot {
  accounts: readonly Account[];
  envelopes: readonly Envelope[];
  movements: readonly Movement[];
}

/** Ingreso recurrente (recordatorio; no se registra solo). */
export interface RecurringIncome {
  id: string;
  label: string;
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
  accountId: string;
}

/** Cada cuánto se repite un pago programado. */
export type ScheduleFrequency = "weekly" | "biweekly" | "monthly" | "bimonthly" | "quarterly" | "semiannual" | "yearly";

/**
 * Gasto que se repite (renta, luz, suscripciones). No se registra solo: cuando
 * llega su fecha aparece en "Por confirmar" y el usuario lo registra (con el
 * monto real si varía) u omite esa vez. Al confirmar u omitir, `nextDate` avanza.
 */
export interface ScheduledPayment {
  id: string;
  label: string;
  /** Monto esperado (centavos). Si `variable`, se confirma con el real. */
  amountMinor: number;
  variable: boolean;
  /** Sobre del que sale y cuenta con la que se paga (puede ser tarjeta). */
  envelopeId: string;
  accountId: string;
  frequency: ScheduleFrequency;
  /** Próxima fecha de cobro ("YYYY-MM-DD"). */
  nextDate: string;
  /** Es una suscripción (streaming, gimnasio…): se agrupa aparte y se avisa antes. */
  subscription: boolean;
  /** Días antes de `nextDate` en que se avisa. */
  remindDaysBefore: number;
}

export interface LedgerSettings {
  recurringIncome: RecurringIncome[];
  /** Pagos programados (recurrentes y suscripciones). */
  scheduled: ScheduledPayment[];
  weekStartsOn: 0 | 1;
  currency: "MXN";
}
