import { z } from "zod";
import { DEFAULT_CATEGORIES } from "./categories";
import { normalizeColor } from "./palette";
import type { Account, Category, CategoryIcon, LedgerSettings, Movement, ScheduledPayment } from "./types";

/**
 * El libro de antes (versión 1, "sobres"): cada peso pertenecía a un sobre y
 * las tarjetas tenían un sobre de reserva. Aquí vive su forma y cómo pasarlo al
 * libro de cuentas y categorías sin perder dinero:
 *
 * - Los saldos de las cuentas y la deuda salen solo de ingresos, gastos,
 *   retiros/depósitos y pagos de tarjeta: se conservan tal cual.
 * - Cada sobre normal pasa a ser una categoría (mismo id, nombre, color y meta → tope).
 * - Los gastos de Disponible o de una reserva quedan en "Otros".
 * - Los movimientos entre sobres (y sus cancelaciones) se descartan: el reparto
 *   ya no existe. Lo que tenía cada sobre se guarda en un aviso para volver a apartarlo.
 */

export const LEGACY_BACKUP_APP = "aurora-ledger";
export const LEGACY_AVAILABLE_ID = "available";

export interface LegacyAccount {
  id: string;
  name: string;
  kind: "debit" | "cash" | "credit";
  archived: boolean;
  card?: { cutoffDay: number; paymentDays: number; reserveEnvelopeId: string };
}

export interface LegacyEnvelope {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: "wallet" | "card" | "piggy" | "banknote" | "calendar" | "chart";
  order: number;
  archived: boolean;
  budget?: { amountMinor: number; period: "week" | "fortnight" | "month" };
}

export interface LegacyMovement {
  id: string;
  kind: "income" | "expense" | "assignment" | "accountTransfer" | "cardPayment" | "reversal";
  date: string;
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
  createdBy?: string;
  scheduleId?: string;
}

export interface LegacySettings {
  recurringIncome: LedgerSettings["recurringIncome"];
  scheduled?: (Omit<ScheduledPayment, "categoryId"> & { envelopeId: string })[];
  weekStartsOn: 0 | 1;
  currency: "MXN";
}

export interface LegacyContents {
  accounts: LegacyAccount[];
  envelopes: LegacyEnvelope[];
  movements: LegacyMovement[];
  settings: LegacySettings | null;
}

const id = z.string().min(1).max(100);
const optionalId = id.optional();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Respaldo de la versión 1 (solo se lee para migrarlo). */
export const legacyBackupSchema = z.object({
  app: z.literal(LEGACY_BACKUP_APP),
  version: z.literal(1),
  exportedAt: z.string(),
  accounts: z
    .array(
      z.object({
        id,
        name: z.string().min(1).max(60),
        kind: z.enum(["debit", "cash", "credit"]),
        archived: z.boolean(),
        card: z.object({ cutoffDay: z.number().int(), paymentDays: z.number().int(), reserveEnvelopeId: id }).optional(),
      }),
    )
    .min(1),
  envelopes: z.array(
    z.object({
      id,
      name: z.string().min(1).max(60),
      description: z.string().max(200),
      color: z.string().regex(/^#[0-9a-f]{6}$/i),
      icon: z.enum(["wallet", "card", "piggy", "banknote", "calendar", "chart"]),
      order: z.number().int(),
      archived: z.boolean(),
      budget: z.object({ amountMinor: z.number().int().positive(), period: z.enum(["week", "fortnight", "month"]) }).optional(),
    }),
  ),
  movements: z.array(
    z.object({
      id,
      createdAt: z.string().min(1),
      createdBy: z.string().max(40).optional(),
      kind: z.enum(["income", "expense", "assignment", "accountTransfer", "cardPayment", "reversal"]),
      date: isoDate,
      amountMinor: z.number().int(),
      concept: z.string().max(120),
      accountId: optionalId,
      toAccountId: optionalId,
      envelopeId: optionalId,
      toEnvelopeId: optionalId,
      reserveEnvelopeId: optionalId,
      reversalOf: optionalId,
      splitId: optionalId,
      installments: z.number().int().optional(),
      installmentOf: optionalId,
      installmentNumber: z.number().int().optional(),
      scheduleId: optionalId,
    }),
  ),
  settings: z.object({
    recurringIncome: z.array(z.object({ id, label: z.string(), weekday: z.number().int(), accountId: id })),
    scheduled: z
      .array(
        z.object({
          id,
          label: z.string().max(60),
          amountMinor: z.number().int(),
          variable: z.boolean(),
          envelopeId: id,
          accountId: id,
          frequency: z.enum(["weekly", "biweekly", "monthly", "bimonthly", "quarterly", "semiannual", "yearly"]),
          nextDate: isoDate,
          subscription: z.boolean(),
          remindDaysBefore: z.number().int(),
        }),
      )
      .default([]),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    currency: z.literal("MXN"),
  }),
});

const ICONS: Record<LegacyEnvelope["icon"], CategoryIcon> = { wallet: "wallet", card: "bill", piggy: "piggy", banknote: "wallet", calendar: "tag", chart: "tag" };

/** Saldo de cada sobre con las reglas de la versión 1 (solo para el aviso de migración). */
export function legacyEnvelopeBalances({ accounts, movements }: Pick<LegacyContents, "accounts" | "movements">): Record<string, number> {
  const kinds = new Map(accounts.map((account) => [account.id, account.kind]));
  const byId = new Map(movements.map((movement) => [movement.id, movement]));
  const balances: Record<string, number> = {};
  const add = (envelopeId: string | undefined, delta: number) => {
    if (envelopeId) balances[envelopeId] = (balances[envelopeId] ?? 0) + delta;
  };
  const apply = (movement: LegacyMovement, sign: 1 | -1) => {
    const a = movement.amountMinor * sign;
    switch (movement.kind) {
      case "income":
        add(movement.envelopeId, a);
        break;
      case "expense":
        if (kinds.get(movement.accountId ?? "") === "credit") {
          if ((movement.installments ?? 1) > 1) break;
          add(movement.envelopeId, -a);
          add(movement.reserveEnvelopeId, a);
        } else add(movement.envelopeId, -a);
        break;
      case "assignment":
        add(movement.envelopeId, -a);
        add(movement.toEnvelopeId, a);
        break;
      case "cardPayment":
        add(movement.reserveEnvelopeId, -a);
        break;
      default:
        break;
    }
  };
  const reversed = new Set<string>();
  for (const movement of movements) {
    if (movement.kind !== "reversal") apply(movement, 1);
    else {
      const original = movement.reversalOf ? byId.get(movement.reversalOf) : undefined;
      if (!original || original.kind === "reversal" || reversed.has(original.id)) continue;
      reversed.add(original.id);
      apply(original, -1);
    }
  }
  return balances;
}

export interface MigratedContents {
  accounts: Account[];
  categories: Category[];
  stashes: [];
  movements: Movement[];
  settings: LedgerSettings;
}

const OTHERS = DEFAULT_CATEGORIES.find((category) => category.id === "cat-otros") as Category;

/** Libro de sobres → libro de cuentas y categorías. `at` = momento de la migración (ISO). */
export function migrateLegacy(legacy: LegacyContents, at: string): MigratedContents {
  const reserveIds = new Set(legacy.accounts.flatMap((account) => (account.card ? [account.card.reserveEnvelopeId] : [])));
  const isCategory = (envelope: LegacyEnvelope) => envelope.id !== LEGACY_AVAILABLE_ID && !reserveIds.has(envelope.id);

  // Cuentas: cada tarjeta se paga con el primer débito activo (se crea uno si no hay).
  const accounts: Account[] = legacy.accounts.map(({ card: _card, ...account }) => ({ ...account }));
  let debit = accounts.find((account) => account.kind === "debit" && !account.archived) ?? accounts.find((account) => account.kind === "debit");
  if (!debit && legacy.accounts.some((account) => account.kind === "credit")) {
    debit = { id: "debit-migrated", name: "Débito", kind: "debit", archived: false };
    accounts.push(debit);
  }
  for (const account of accounts) {
    const card = legacy.accounts.find((candidate) => candidate.id === account.id)?.card;
    if (account.kind === "credit" && card && debit) account.card = { cutoffDay: card.cutoffDay, paymentDays: card.paymentDays, payFromAccountId: debit.id };
  }

  // Categorías: los sobres normales, y "Otros" para lo que salía de Disponible o de una reserva.
  const categories: Category[] = legacy.envelopes.filter(isCategory).map((envelope) => ({
    id: envelope.id,
    name: envelope.name.trim().slice(0, 20),
    color: normalizeColor(envelope.color),
    icon: ICONS[envelope.icon] ?? "tag",
    order: envelope.order,
    archived: envelope.archived,
    ...(envelope.budget ? { budget: envelope.budget } : {}),
  }));
  const existingOthers = categories.find((category) => !category.archived && category.name.trim().toLocaleLowerCase("es") === "otros");
  const othersId = existingOthers?.id ?? OTHERS.id;
  if (!existingOthers) categories.push({ ...OTHERS, order: Math.max(-1, ...categories.map((category) => category.order)) + 1 });
  const categoryFor = (envelopeId: string | undefined) => (envelopeId && categories.some((category) => category.id === envelopeId) ? envelopeId : othersId);

  // Movimientos: los que mueven dinero real o deuda se conservan; los repartos entre sobres no.
  const kept = new Set<string>();
  const movements: Movement[] = [];
  for (const movement of legacy.movements) {
    const base = {
      id: movement.id,
      date: movement.date,
      createdAt: movement.createdAt,
      amountMinor: movement.amountMinor,
      concept: movement.concept,
      ...(movement.createdBy ? { createdBy: movement.createdBy } : {}),
    };
    let next: Movement | null = null;
    switch (movement.kind) {
      case "income":
        next = { ...base, kind: "income", accountId: movement.accountId };
        break;
      case "expense":
        next = {
          ...base,
          kind: "expense",
          accountId: movement.accountId,
          categoryId: categoryFor(movement.envelopeId),
          ...(movement.splitId ? { splitId: movement.splitId } : {}),
          ...((movement.installments ?? 1) > 1 ? { installments: movement.installments } : {}),
          ...(movement.scheduleId ? { scheduleId: movement.scheduleId } : {}),
        };
        break;
      case "accountTransfer":
        next = { ...base, kind: "transfer", accountId: movement.accountId, toAccountId: movement.toAccountId };
        break;
      case "cardPayment":
        next = { ...base, kind: "cardPayment", accountId: movement.accountId, toAccountId: movement.toAccountId };
        break;
      case "reversal":
        if (movement.reversalOf && kept.has(movement.reversalOf)) next = { ...base, kind: "reversal", reversalOf: movement.reversalOf };
        break;
      case "assignment":
        break;
    }
    if (next) {
      kept.add(movement.id);
      movements.push(next);
    }
  }

  // Lo que tenía cada sobre normal, para volver a apartarlo (Ahorros, Fondo…).
  const balances = legacyEnvelopeBalances(legacy);
  const notice = legacy.envelopes
    .filter((envelope) => isCategory(envelope) && (balances[envelope.id] ?? 0) > 0)
    .sort((a, b) => a.order - b.order)
    .map((envelope) => ({ name: envelope.name, amountMinor: balances[envelope.id] ?? 0 }));

  const settings = legacy.settings;
  return {
    accounts,
    categories,
    stashes: [],
    movements,
    settings: {
      recurringIncome: settings?.recurringIncome ?? [],
      scheduled: (settings?.scheduled ?? []).map(({ envelopeId, ...schedule }) => ({ ...schedule, categoryId: categoryFor(envelopeId) })),
      // La semana nueva va de domingo a sábado (se cambia en Ajustes).
      weekStartsOn: 0,
      currency: "MXN",
      migrationNotice: { migratedAt: at, envelopes: notice.slice(0, 100) },
    },
  };
}
