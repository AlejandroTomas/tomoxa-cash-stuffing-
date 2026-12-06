/**
 * Libro de movimientos: tipos del dominio. Montos siempre en centavos (enteros
 * positivos) y fechas locales "YYYY-MM-DD" (ver `@/utils/localDate`).
 *
 * Tres cosas separadas:
 * - **Cuenta**: dónde está el dinero (efectivo, débito) o la deuda (tarjeta).
 * - **Categoría**: en qué se gastó, con un tope opcional por periodo. No guarda dinero.
 * - **Apartado**: dinero guardado dentro de una cuenta que no está libre (Ahorros).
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
  /** Cuenta de débito con la que se paga: lo que se debe se reserva ahí solo. */
  payFromAccountId: string;
}

/** Semana, quincena (del 1 al 15 y del 16 a fin de mes) o mes. */
export type BudgetPeriod = "week" | "fortnight" | "month";

/** Tope de gasto de una categoría por periodo. Solo una métrica: no aparta dinero. */
export interface CategoryBudget {
  amountMinor: number;
  period: BudgetPeriod;
}

export type CategoryIcon =
  | "tag"
  | "cart"
  | "car"
  | "bus"
  | "fuel"
  | "food"
  | "coffee"
  | "home"
  | "bill"
  | "health"
  | "party"
  | "gift"
  | "shirt"
  | "kids"
  | "pet"
  | "school"
  | "phone"
  | "travel"
  | "piggy"
  | "wallet";

/** En qué se gasta. */
export interface Category {
  id: string;
  name: string;
  color: string;
  icon: CategoryIcon;
  /** Orden en las listas (menor = primero). */
  order: number;
  /** Archivada: no se ofrece al registrar; su historial se conserva. */
  archived: boolean;
  budget?: CategoryBudget;
}

/** Dinero guardado (Ahorros, Emergencias). Puede tener una parte en cada cuenta. */
export interface Stash {
  id: string;
  name: string;
  color: string;
  order: number;
  archived: boolean;
  /** Meta opcional (centavos), solo para mostrar el avance. */
  goalMinor?: number;
}

export type MovementKind = "income" | "expense" | "transfer" | "cardPayment" | "setAside" | "release" | "adjustment" | "reversal";

/** Hacia dónde mueve un ajuste el saldo (o la deuda, en una tarjeta). */
export type AdjustmentDirection = "up" | "down";

/**
 * Registro inmutable. Para corregir se crea un `reversal` que lo cancela.
 * Qué campos usa cada tipo:
 * - income:      accountId (débito/efectivo)
 * - expense:     accountId (cualquiera) + categoryId; con `stashId` sale de ese apartado
 * - transfer:    accountId → toAccountId (débito/efectivo): retiro, depósito, entre débitos
 * - cardPayment: accountId (débito/efectivo) → toAccountId (crédito)
 * - setAside:    accountId → stashId (aparta dinero libre de esa cuenta)
 * - release:     stashId → accountId (lo regresa a libre)
 * - adjustment:  accountId + direction (cuadrar con lo que se contó: sube o baja
 *                el saldo, o la deuda en una tarjeta). No es gasto ni ingreso: no
 *                cuenta en topes ni reportes
 * - reversal:    reversalOf
 *
 * Extras opcionales:
 * - splitId:      partes de un mismo gasto pagado con varias formas (se cancelan juntas)
 * - installments: compra con tarjeta a meses sin intereses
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
  categoryId?: string;
  stashId?: string;
  reversalOf?: string;
  splitId?: string;
  installments?: number;
  /** Solo en `adjustment`. */
  direction?: AdjustmentDirection;
  /** Usuario que lo registró (libro compartido). */
  createdBy?: string;
  /** Pago programado del que salió (al confirmarlo). */
  scheduleId?: string;
}

/** Datos del libro que hacen falta para calcular saldos y validar. */
export interface LedgerSnapshot {
  accounts: readonly Account[];
  categories: readonly Category[];
  stashes: readonly Stash[];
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
  /** Categoría del gasto y cuenta con la que se paga (puede ser tarjeta). */
  categoryId: string;
  accountId: string;
  frequency: ScheduleFrequency;
  /** Próxima fecha de cobro ("YYYY-MM-DD"). */
  nextDate: string;
  /** Es una suscripción (streaming, gimnasio…): se agrupa aparte y se avisa antes. */
  subscription: boolean;
  /** Días antes de `nextDate` en que se avisa. */
  remindDaysBefore: number;
}

/** Lo que tenía cada sobre cuando el libro pasó de sobres a cuentas (para volver a apartar). */
export interface MigrationNotice {
  migratedAt: string;
  envelopes: { name: string; amountMinor: number }[];
}

export interface LedgerSettings {
  recurringIncome: RecurringIncome[];
  /** Pagos programados (recurrentes y suscripciones). */
  scheduled: ScheduledPayment[];
  /** 0 = la semana va de domingo a sábado; 1 = de lunes a domingo. */
  weekStartsOn: 0 | 1;
  currency: "MXN";
  /** Aviso de la migración desde sobres (se quita al cerrarlo). */
  migrationNotice?: MigrationNotice;
}
