import { DEFAULT_CATEGORIES, DEFAULT_STASHES } from "./categories";
import { PALETTE } from "./palette";
import type { Account, Category, LedgerSettings, Movement, Stash } from "./types";
import type { MovementDraft } from "./validation";

/**
 * Datos de ejemplo para explorar la app: tres semanas (15 nov – 5 dic 2026)
 * con efectivo y débito separados, compras con tarjeta que se reservan solas en
 * el débito, una compra a meses y topes semanales. Cada movimiento pasa
 * `checkMovement` (lo prueba un test).
 */

export const SEED_ACCOUNTS: Account[] = [
  { id: "cash", name: "Efectivo", kind: "cash", archived: false },
  { id: "debit", name: "Débito", kind: "debit", archived: false },
  { id: "visa", name: "Tarjeta de crédito", kind: "credit", archived: false, card: { cutoffDay: 15, paymentDays: 20, payFromAccountId: "debit" } },
];

const WEEKLY: Record<string, number> = { "cat-despensa": 150000, "cat-comida": 50000, "cat-transporte": 100000, "cat-salidas": 60000 };

export const SEED_CATEGORIES: Category[] = DEFAULT_CATEGORIES.map((category) =>
  WEEKLY[category.id] ? { ...category, budget: { amountMinor: WEEKLY[category.id], period: "week" } } : category,
);

export const SEED_STASHES: Stash[] = [
  { ...DEFAULT_STASHES[0], goalMinor: 2_000_000 },
  { id: "stash-emergencias", name: "Emergencias", color: PALETTE[2], order: 1, archived: false },
];

export const DEFAULT_SETTINGS: LedgerSettings = {
  recurringIncome: [{ id: "payroll", label: "Nómina", weekday: 5, accountId: "debit" }],
  scheduled: [
    { id: "rent", label: "Renta", amountMinor: 450000, variable: false, categoryId: "cat-casa", accountId: "debit", frequency: "monthly", nextDate: "2026-12-22", subscription: false, remindDaysBefore: 3 },
    { id: "power", label: "Luz", amountMinor: 45000, variable: true, categoryId: "cat-casa", accountId: "debit", frequency: "bimonthly", nextDate: "2027-02-03", subscription: false, remindDaysBefore: 5 },
    { id: "streaming", label: "Streaming", amountMinor: 21900, variable: false, categoryId: "cat-salidas", accountId: "visa", frequency: "monthly", nextDate: "2026-12-14", subscription: true, remindDaysBefore: 2 },
  ],
  weekStartsOn: 0,
  currency: "MXN",
};

const pesos = (value: number) => Math.round(value * 100);
type AccountId = "cash" | "debit" | "visa";

const income = (date: string, concept: string, amount: number, accountId: "debit" | "cash"): MovementDraft => ({ kind: "income", date, concept, amountMinor: pesos(amount), accountId });
const spend = (date: string, concept: string, amount: number, categoryId: string, accountId: AccountId, extra: Partial<MovementDraft> = {}): MovementDraft => ({
  kind: "expense",
  date,
  concept,
  amountMinor: pesos(amount),
  categoryId,
  accountId,
  ...extra,
});
const setAside = (date: string, amount: number, stashId: string, accountId: "debit" | "cash"): MovementDraft => ({ kind: "setAside", date, concept: "Apartar", amountMinor: pesos(amount), stashId, accountId });
const withdraw = (date: string, amount: number): MovementDraft => ({ kind: "transfer", date, concept: "Retiro de efectivo", amountMinor: pesos(amount), accountId: "debit", toAccountId: "cash" });

/** Historia en orden cronológico (dentro de un día, en el orden escrito). */
export const SEED_DRAFTS: MovementDraft[] = [
  income("2026-11-13", "Saldo inicial", 8000, "debit"),
  income("2026-11-13", "Efectivo en casa", 1500, "cash"),
  setAside("2026-11-13", 2000, "stash-ahorro", "debit"),
  spend("2026-11-14", "Streaming", 219, "cat-salidas", "visa", { scheduleId: "streaming" }),
  setAside("2026-11-14", 500, "stash-emergencias", "cash"),
  withdraw("2026-11-15", 1000),
  spend("2026-11-16", "Pasajes", 150, "cat-transporte", "cash"),
  spend("2026-11-17", "Súper", 820, "cat-despensa", "debit"),
  spend("2026-11-18", "Gasolina", 400, "cat-transporte", "visa"),
  spend("2026-11-19", "Tacos", 180, "cat-comida", "cash"),
  income("2026-11-20", "Nómina", 4200, "debit"),
  spend("2026-11-21", "Cine", 260, "cat-salidas", "visa"),
  spend("2026-11-22", "Renta", 4500, "cat-casa", "debit", { scheduleId: "rent" }),
  spend("2026-11-23", "Pasajes", 120, "cat-transporte", "cash"),
  spend("2026-11-24", "Mercado", 350, "cat-despensa", "cash"),
  spend("2026-11-25", "Farmacia", 215.9, "cat-salud", "visa"),
  income("2026-11-27", "Nómina", 4200, "debit"),
  setAside("2026-11-27", 800, "stash-ahorro", "debit"),
  spend("2026-11-28", "Súper", 1100, "cat-despensa", "visa"),
  withdraw("2026-11-29", 800),
  spend("2026-11-30", "Gasolina", 450, "cat-transporte", "visa"),
  spend("2026-12-01", "Comida fuera", 240, "cat-comida", "debit"),
  { kind: "cardPayment", date: "2026-12-01", concept: "Pago de Tarjeta de crédito", amountMinor: pesos(219), accountId: "debit", toAccountId: "visa" },
  spend("2026-12-02", "Pasajes", 90, "cat-transporte", "cash"),
  spend("2026-12-03", "Luz", 450, "cat-casa", "debit", { scheduleId: "power" }),
  income("2026-12-04", "Nómina", 4200, "debit"),
  spend("2026-12-04", "Pantalla", 6000, "cat-casa", "visa", { installments: 6 }),
  spend("2026-12-05", "Salida con amigos", 380, "cat-salidas", "debit"),
];

/** Movimientos sembrados con ids y `createdAt` estables (el orden de la lista se conserva). */
export function seedMovements(): Movement[] {
  return SEED_DRAFTS.map((draft, index) => ({
    ...draft,
    id: `seed-${String(index + 1).padStart(3, "0")}`,
    createdAt: `${draft.date}T12:${String(Math.floor(index / 60)).padStart(2, "0")}:${String(index % 60).padStart(2, "0")}.000Z`,
  }));
}

/** Cómo empezar el libro: de cero o con la historia de ejemplo. */
export type StartMode = "empty" | "sample";

/** De cero: efectivo y débito, las categorías de siempre y un apartado de Ahorros. */
export const EMPTY_ACCOUNTS: Account[] = SEED_ACCOUNTS.filter((account) => account.kind !== "credit");

/** Sin ingresos recurrentes ni pagos programados de demostración. */
export const EMPTY_SETTINGS: LedgerSettings = { ...DEFAULT_SETTINGS, recurringIncome: [], scheduled: [] };

/** Ajustes guardados por una versión anterior → completos. */
export function normalizeSettings(settings: Partial<LedgerSettings> | null | undefined): LedgerSettings {
  if (!settings) return EMPTY_SETTINGS;
  return { ...EMPTY_SETTINGS, ...settings, scheduled: settings.scheduled ?? [], recurringIncome: settings.recurringIncome ?? [] };
}

/** Lo que se guarda al empezar. */
export function startingData(mode: StartMode): { accounts: Account[]; categories: Category[]; stashes: Stash[]; movements: Movement[]; settings: LedgerSettings } {
  if (mode === "sample") return { accounts: SEED_ACCOUNTS, categories: SEED_CATEGORIES, stashes: SEED_STASHES, movements: seedMovements(), settings: DEFAULT_SETTINGS };
  return { accounts: EMPTY_ACCOUNTS, categories: DEFAULT_CATEGORIES, stashes: DEFAULT_STASHES, movements: [], settings: EMPTY_SETTINGS };
}
