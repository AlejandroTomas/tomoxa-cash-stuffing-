import { z } from "zod";
import { formatMinor, parseAmountMinor } from "./money";
import type { Account, Category, Stash } from "./types";
import { CONCEPT_MAX, type LedgerIssue, type MovementDraft } from "./validation";

/** Tipos que se registran desde la hoja de registro (cancelar va aparte). */
export type RecordKind = "expense" | "income" | "transfer" | "cardPayment" | "setAside" | "release";

export const RECORD_KINDS: { kind: RecordKind; label: string }[] = [
  { kind: "expense", label: "Gasto" },
  { kind: "income", label: "Ingreso" },
  { kind: "transfer", label: "Retiro o depósito" },
  { kind: "cardPayment", label: "Pagar tarjeta" },
  { kind: "setAside", label: "Apartar" },
  { kind: "release", label: "Sacar de apartado" },
];

/** Valores del formulario: todo texto (como lo dan los campos). Lo que no aplica al tipo se ignora. */
export const movementFormSchema = z.object({
  kind: z.enum(["expense", "income", "transfer", "cardPayment", "setAside", "release"]),
  amount: z.string().trim().min(1, "Escribe un monto."),
  concept: z.string().trim().max(CONCEPT_MAX, `Máximo ${CONCEPT_MAX} caracteres.`),
  date: z.string().min(1, "Elige una fecha."),
  accountId: z.string(),
  toAccountId: z.string(),
  categoryId: z.string(),
  /** Gasto pagado con lo de un apartado ("" = de lo libre). Apartar/sacar: el apartado. */
  stashId: z.string(),
  /** Meses sin intereses ("1" = de contado). Solo gasto con tarjeta. */
  installments: z.string(),
  /** Pago dividido: dos o más formas de pago del gasto (vacío = una sola, `accountId`). */
  splits: z.array(z.object({ accountId: z.string(), amount: z.string() })),
});

export type MovementForm = z.infer<typeof movementFormSchema>;
export type MovementFormField = Exclude<keyof MovementForm, "splits"> | `splits.${number}.accountId` | `splits.${number}.amount` | "root";

/** Resultado de leer el formulario: los movimientos a registrar (varios si el pago se dividió) o el campo con su mensaje. */
export type FormResult = { drafts: MovementDraft[] } | { field: MovementFormField; message: string };

interface Names {
  accounts: readonly Account[];
  categories: readonly Category[];
  stashes: readonly Stash[];
}

/** Concepto cuando se deja vacío: el nombre de la categoría, "Retiro de efectivo", "Pago de Nu"… */
export function defaultConcept(form: Pick<MovementForm, "kind" | "accountId" | "toAccountId" | "categoryId" | "stashId">, { accounts, categories, stashes }: Names): string {
  const account = (id: string) => accounts.find((candidate) => candidate.id === id);
  switch (form.kind) {
    case "expense":
      return categories.find((category) => category.id === form.categoryId)?.name ?? "";
    case "income":
      return "Ingreso";
    case "cardPayment":
      return `Pago de ${account(form.toAccountId)?.name ?? "tarjeta"}`;
    case "transfer": {
      const [from, to] = [account(form.accountId)?.kind, account(form.toAccountId)?.kind];
      if (from === "debit" && to === "cash") return "Retiro de efectivo";
      if (from === "cash" && to === "debit") return "Depósito a débito";
      return `${account(form.accountId)?.name ?? ""} → ${account(form.toAccountId)?.name ?? ""}`;
    }
    case "setAside":
      return `Apartar en ${stashes.find((stash) => stash.id === form.stashId)?.name ?? "apartado"}`;
    case "release":
      return `Sacar de ${stashes.find((stash) => stash.id === form.stashId)?.name ?? "apartado"}`;
  }
}

/**
 * Formulario → movimientos. Devuelve los borradores o el campo con su mensaje.
 * Las reglas de saldo las pone `checkMovement`; aquí solo se arma.
 */
export function draftFromForm(form: MovementForm, names: Names): FormResult {
  const amountMinor = parseAmountMinor(form.amount);
  if (amountMinor === null) return { field: "amount", message: "Escribe un monto válido, por ejemplo 250 o 99.90." };
  const concept = (form.concept.trim() || defaultConcept(form, names)).slice(0, CONCEPT_MAX);
  if (!concept) return { field: form.kind === "expense" ? "categoryId" : "concept", message: form.kind === "expense" ? "Elige la categoría." : "¿De qué es? Por ejemplo, Nómina." };
  const base = { date: form.date, concept, amountMinor };
  const kindOf = (id: string) => names.accounts.find((account) => account.id === id)?.kind;
  switch (form.kind) {
    case "expense": {
      if (!form.categoryId) return { field: "categoryId", message: "Elige la categoría." };
      if (form.splits.length > 1) return splitDrafts(form, { ...base, kind: "expense", categoryId: form.categoryId }, names.accounts);
      if (!form.accountId) return { field: "accountId", message: "Elige con qué pagaste." };
      const credit = kindOf(form.accountId) === "credit";
      const installments = credit ? Number(form.installments) || 1 : 1;
      return {
        drafts: [
          {
            ...base,
            kind: "expense",
            accountId: form.accountId,
            categoryId: form.categoryId,
            ...(!credit && form.stashId ? { stashId: form.stashId } : {}),
            ...(installments > 1 ? { installments } : {}),
          },
        ],
      };
    }
    case "income":
      if (!form.accountId) return { field: "accountId", message: "Elige a dónde entró." };
      return { drafts: [{ ...base, kind: "income", accountId: form.accountId }] };
    case "cardPayment":
      if (!form.toAccountId) return { field: "toAccountId", message: "Elige la tarjeta." };
      if (!form.accountId) return { field: "accountId", message: "Elige con qué la pagas." };
      return { drafts: [{ ...base, kind: "cardPayment", accountId: form.accountId, toAccountId: form.toAccountId }] };
    case "transfer":
      if (!form.accountId) return { field: "accountId", message: "Elige de dónde sale." };
      if (!form.toAccountId) return { field: "toAccountId", message: "Elige a dónde entra." };
      return { drafts: [{ ...base, kind: "transfer", accountId: form.accountId, toAccountId: form.toAccountId }] };
    case "setAside":
    case "release":
      if (!form.stashId) return { field: "stashId", message: "Elige el apartado." };
      if (!form.accountId) return { field: "accountId", message: "Elige la cuenta." };
      return { drafts: [{ ...base, kind: form.kind, accountId: form.accountId, stashId: form.stashId }] };
  }
}

/** Una parte por forma de pago; deben sumar el monto del gasto y no repetir cuenta. */
function splitDrafts(form: MovementForm, base: MovementDraft, accounts: readonly Account[]): FormResult {
  const drafts: MovementDraft[] = [];
  const used = new Set<string>();
  for (const [index, split] of form.splits.entries()) {
    if (!split.accountId) return { field: `splits.${index}.accountId`, message: "Elige con qué pagaste." };
    if (used.has(split.accountId)) return { field: `splits.${index}.accountId`, message: "Esa cuenta ya está en el pago." };
    if (!accounts.some((account) => account.id === split.accountId)) return { field: `splits.${index}.accountId`, message: "Elige con qué pagaste." };
    used.add(split.accountId);
    const amountMinor = parseAmountMinor(split.amount);
    if (amountMinor === null) return { field: `splits.${index}.amount`, message: "Escribe un monto." };
    drafts.push({ ...base, amountMinor, accountId: split.accountId });
  }
  const sum = drafts.reduce((total, draft) => total + draft.amountMinor, 0);
  if (sum !== base.amountMinor) return { field: "root", message: `Las formas de pago suman ${formatMinor(sum)}; el gasto es de ${formatMinor(base.amountMinor)}.` };
  return { drafts };
}

/** Campo del formulario donde se muestra un problema del libro. */
export function formFieldOf(issue: LedgerIssue): MovementFormField {
  switch (issue.field) {
    case "amountMinor":
      return "amount";
    case "concept":
    case "date":
    case "accountId":
    case "toAccountId":
    case "categoryId":
    case "stashId":
    case "installments":
      return issue.field;
    default:
      return "root";
  }
}
