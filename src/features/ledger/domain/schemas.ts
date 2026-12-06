import { z } from "zod";

/**
 * Forma de los datos del libro (Zod). La usan el respaldo (al leer un archivo)
 * y la API (al recibir una petición): ninguno confía en lo que llega. Las
 * reglas de negocio (saldos, nombres repetidos…) no van aquí sino en
 * `validation.ts`, `categories.ts`, `accounts.ts` y `cards.ts`.
 */

export const idSchema = z.string().min(1).max(100);
const optionalId = idSchema.optional();
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);
const budgetSchema = z.object({ amountMinor: z.number().int().positive(), period: z.enum(["week", "fortnight", "month"]) });

export const accountSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(60),
  kind: z.enum(["debit", "cash", "credit"]),
  archived: z.boolean(),
  card: z.object({ cutoffDay: z.number().int(), paymentDays: z.number().int(), payFromAccountId: idSchema }).optional(),
});

export const categoryIconSchema = z.enum([
  "tag",
  "cart",
  "car",
  "bus",
  "fuel",
  "food",
  "coffee",
  "home",
  "bill",
  "health",
  "party",
  "gift",
  "shirt",
  "kids",
  "pet",
  "school",
  "phone",
  "travel",
  "piggy",
  "wallet",
]);

export const categorySchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(60),
  color: colorSchema,
  icon: categoryIconSchema,
  order: z.number().int(),
  archived: z.boolean(),
  budget: budgetSchema.optional(),
});

export const stashSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(60),
  color: colorSchema,
  order: z.number().int(),
  archived: z.boolean(),
  goalMinor: z.number().int().positive().optional(),
});

const movementFields = {
  kind: z.enum(["income", "expense", "transfer", "cardPayment", "setAside", "release", "adjustment", "reversal"]),
  date: isoDateSchema,
  amountMinor: z.number().int(),
  concept: z.string().max(120),
  accountId: optionalId,
  toAccountId: optionalId,
  categoryId: optionalId,
  stashId: optionalId,
  reversalOf: optionalId,
  splitId: optionalId,
  installments: z.number().int().optional(),
  scheduleId: optionalId,
  direction: z.enum(["up", "down"]).optional(),
};

export const movementSchema = z.object({
  id: idSchema,
  createdAt: z.string().min(1),
  createdBy: z.string().max(40).optional(),
  ...movementFields,
});

/** Lo que manda la interfaz para registrar: sin id, fecha de registro ni autor (los pone el servidor). */
export const movementDraftSchema = z.object(movementFields).strict();

export const scheduledPaymentSchema = z.object({
  id: idSchema,
  label: z.string().max(60),
  amountMinor: z.number().int(),
  variable: z.boolean(),
  categoryId: idSchema,
  accountId: idSchema,
  frequency: z.enum(["weekly", "biweekly", "monthly", "bimonthly", "quarterly", "semiannual", "yearly"]),
  nextDate: isoDateSchema,
  subscription: z.boolean(),
  remindDaysBefore: z.number().int(),
});

export const settingsSchema = z.object({
  recurringIncome: z.array(z.object({ id: idSchema, label: z.string(), weekday: z.number().int(), accountId: idSchema })),
  scheduled: z.array(scheduledPaymentSchema).default([]),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  currency: z.literal("MXN"),
  migrationNotice: z
    .object({ migratedAt: z.string(), envelopes: z.array(z.object({ name: z.string().max(60), amountMinor: z.number().int() })).max(100) })
    .optional(),
});

export const accountInputSchema = z.object({
  id: optionalId,
  name: z.string().max(60),
  kind: z.enum(["debit", "cash", "credit"]),
  cutoffDay: z.number().int().optional(),
  paymentDays: z.number().int().optional(),
  payFromAccountId: optionalId,
});
