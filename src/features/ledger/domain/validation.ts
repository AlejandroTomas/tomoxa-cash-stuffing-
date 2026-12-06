import { parseLocalDate } from "@/utils/localDate";
import { computeBalances, freeIn } from "./balances";
import { deferredByCard, installmentPlans, MAX_INSTALLMENTS } from "./installments";
import { formatMinor } from "./money";
import type { Account, LedgerSnapshot, Movement } from "./types";

/** Lo que se va a registrar (el servicio pone `id` y `createdAt`). */
export type MovementDraft = Omit<Movement, "id" | "createdAt">;

export type IssueCode =
  | "INVALID_AMOUNT"
  | "INVALID_DATE"
  | "INVALID_CONCEPT"
  | "UNKNOWN_ACCOUNT"
  | "WRONG_ACCOUNT_KIND"
  | "ARCHIVED"
  | "UNKNOWN_CATEGORY"
  | "UNKNOWN_STASH"
  | "SAME_SOURCE_AND_TARGET"
  | "INSUFFICIENT_FUNDS"
  | "OVERPAYMENT"
  | "UNKNOWN_MOVEMENT"
  | "ALREADY_REVERSED"
  | "NOT_REVERSIBLE"
  | "INVALID_INSTALLMENTS"
  | "INVALID_DIRECTION";

/** Por qué no se puede registrar. `message` es seguro para mostrar; `field` señala el campo. */
export interface LedgerIssue {
  code: IssueCode;
  field: keyof MovementDraft | "form";
  message: string;
}

export const CONCEPT_MAX = 80;

function isValidDate(date: string): boolean {
  try {
    return !Number.isNaN(parseLocalDate(date).getTime());
  } catch {
    return false;
  }
}

/** Campos que cada tipo admite (lo demás debe venir vacío). */
const ALLOWED: Record<Movement["kind"], readonly (keyof MovementDraft)[]> = {
  income: ["accountId"],
  expense: ["accountId", "categoryId", "stashId", "splitId", "installments", "scheduleId"],
  transfer: ["accountId", "toAccountId"],
  cardPayment: ["accountId", "toAccountId"],
  setAside: ["accountId", "stashId"],
  release: ["accountId", "stashId"],
  adjustment: ["accountId", "direction"],
  reversal: ["reversalOf"],
};
const OPTIONAL_FIELDS: readonly (keyof MovementDraft)[] = ["accountId", "toAccountId", "categoryId", "stashId", "reversalOf", "splitId", "installments", "scheduleId", "direction"];

/**
 * Reglas del libro. Devuelve el primer problema o `null` si el movimiento es
 * válido. El efectivo y el débito nunca quedan en negativo, la deuda nunca baja
 * de cero y un apartado nunca queda en negativo. Gastar dinero que estaba
 * reservado para la tarjeta sí se puede (es físico): se avisa, no se bloquea.
 */
export function checkMovement(draft: MovementDraft, snapshot: LedgerSnapshot): LedgerIssue | null {
  const accounts = new Map(snapshot.accounts.map((account) => [account.id, account]));
  const issue = (code: IssueCode, field: LedgerIssue["field"], message: string): LedgerIssue => ({ code, field, message });

  const account = (id: string | undefined, field: "accountId" | "toAccountId", kinds: Account["kind"][]): LedgerIssue | Account => {
    const found = id ? accounts.get(id) : undefined;
    if (!found) return issue("UNKNOWN_ACCOUNT", field, "Elige una cuenta.");
    if (found.archived) return issue("ARCHIVED", field, `La cuenta ${found.name} está archivada.`);
    if (!kinds.includes(found.kind)) return issue("WRONG_ACCOUNT_KIND", field, `${found.name} no sirve para este movimiento.`);
    return found;
  };
  const stash = (id: string | undefined): LedgerIssue | null => {
    const found = id ? snapshot.stashes.find((candidate) => candidate.id === id) : undefined;
    if (!found) return issue("UNKNOWN_STASH", "stashId", "Elige un apartado.");
    if (found.archived) return issue("ARCHIVED", "stashId", `El apartado ${found.name} está archivado.`);
    return null;
  };
  const isIssue = (value: unknown): value is LedgerIssue => typeof value === "object" && value !== null && "code" in value;

  for (const field of OPTIONAL_FIELDS) {
    if (draft[field] !== undefined && !ALLOWED[draft.kind].includes(field)) return issue("WRONG_ACCOUNT_KIND", "form", "El movimiento trae datos que no le corresponden.");
  }

  if (draft.kind === "reversal") {
    const original = snapshot.movements.find((movement) => movement.id === draft.reversalOf);
    if (!original) return issue("UNKNOWN_MOVEMENT", "reversalOf", "Ese movimiento no existe.");
    if (original.kind === "reversal") return issue("NOT_REVERSIBLE", "reversalOf", "Una cancelación no se puede cancelar.");
    if (snapshot.movements.some((movement) => movement.kind === "reversal" && movement.reversalOf === original.id)) {
      return issue("ALREADY_REVERSED", "reversalOf", "Ese movimiento ya está cancelado.");
    }
  } else {
    if (!Number.isSafeInteger(draft.amountMinor) || draft.amountMinor <= 0) return issue("INVALID_AMOUNT", "amountMinor", "Escribe un monto mayor a cero.");
    if (!draft.concept.trim() || draft.concept.trim().length > CONCEPT_MAX) return issue("INVALID_CONCEPT", "concept", `Escribe un concepto (máximo ${CONCEPT_MAX} caracteres).`);
  }
  if (!isValidDate(draft.date)) return issue("INVALID_DATE", "date", "Elige una fecha válida.");

  switch (draft.kind) {
    case "income": {
      const target = account(draft.accountId, "accountId", ["debit", "cash"]);
      if (isIssue(target)) return target;
      break;
    }
    case "expense": {
      const source = account(draft.accountId, "accountId", ["debit", "cash", "credit"]);
      if (isIssue(source)) return source;
      const category = snapshot.categories.find((candidate) => candidate.id === draft.categoryId);
      if (!category) return issue("UNKNOWN_CATEGORY", "categoryId", "Elige una categoría.");
      if (category.archived) return issue("ARCHIVED", "categoryId", `La categoría ${category.name} está archivada.`);
      if (draft.stashId !== undefined) {
        if (source.kind === "credit") return issue("WRONG_ACCOUNT_KIND", "stashId", "Con tarjeta no se gasta de un apartado: el apartado es dinero de efectivo o débito.");
        const problem = stash(draft.stashId);
        if (problem) return problem;
      }
      if (draft.installments !== undefined) {
        if (source.kind !== "credit") return issue("INVALID_INSTALLMENTS", "installments", "Los meses sin intereses son solo con tarjeta de crédito.");
        if (!Number.isInteger(draft.installments) || draft.installments < 2 || draft.installments > MAX_INSTALLMENTS) {
          return issue("INVALID_INSTALLMENTS", "installments", `Elige de 2 a ${MAX_INSTALLMENTS} meses.`);
        }
        if (draft.amountMinor < draft.installments) return issue("INVALID_INSTALLMENTS", "amountMinor", "El monto es muy pequeño para dividirlo en meses.");
      }
      break;
    }
    case "transfer": {
      const from = account(draft.accountId, "accountId", ["debit", "cash"]);
      if (isIssue(from)) return from;
      const to = account(draft.toAccountId, "toAccountId", ["debit", "cash"]);
      if (isIssue(to)) return to;
      if (from.id === to.id) return issue("SAME_SOURCE_AND_TARGET", "toAccountId", "Elige una cuenta distinta a la de origen.");
      break;
    }
    case "cardPayment": {
      const from = account(draft.accountId, "accountId", ["debit", "cash"]);
      if (isIssue(from)) return from;
      const card = account(draft.toAccountId, "toAccountId", ["credit"]);
      if (isIssue(card)) return card;
      break;
    }
    case "setAside":
    case "release": {
      const target = account(draft.accountId, "accountId", ["debit", "cash"]);
      if (isIssue(target)) return target;
      const problem = stash(draft.stashId);
      if (problem) return problem;
      break;
    }
    case "adjustment": {
      const target = account(draft.accountId, "accountId", ["debit", "cash", "credit"]);
      if (isIssue(target)) return target;
      if (draft.direction !== "up" && draft.direction !== "down") return issue("INVALID_DIRECTION", "direction", "Indica si el ajuste sube o baja.");
      break;
    }
    case "reversal":
      break;
  }

  // Reglas de saldo: se prueba el libro con el movimiento ya aplicado.
  const before = computeBalances(snapshot);
  const candidate: Movement = { ...draft, id: "__candidate__", createdAt: "" };
  const after = computeBalances({ ...snapshot, movements: [...snapshot.movements, candidate] });
  const field = draft.kind === "reversal" ? "form" : "amountMinor";
  for (const [id, value] of Object.entries(after.accounts)) {
    if (value < 0 && value < (before.accounts[id] ?? 0)) {
      const name = accounts.get(id)?.name ?? "la cuenta";
      return issue("INSUFFICIENT_FUNDS", field, `No alcanza: en ${name} hay ${formatMinor(Math.max(0, before.accounts[id] ?? 0))}.`);
    }
  }
  for (const [id, value] of Object.entries(after.debt)) {
    if (value < 0 && value < (before.debt[id] ?? 0)) return issue("OVERPAYMENT", field, `Pagas de más: la deuda de ${accounts.get(id)?.name ?? "la tarjeta"} es de ${formatMinor(Math.max(0, before.debt[id] ?? 0))}.`);
  }
  for (const [stashId, byAccount] of Object.entries(after.stashes)) {
    for (const [accountId, value] of Object.entries(byAccount)) {
      if (value < 0 && value < (before.stashes[stashId]?.[accountId] ?? 0)) {
        const name = snapshot.stashes.find((candidateStash) => candidateStash.id === stashId)?.name ?? "el apartado";
        const where = accounts.get(accountId)?.name ?? "esa cuenta";
        return issue("INSUFFICIENT_FUNDS", field, `No alcanza: en ${name} (${where}) hay ${formatMinor(Math.max(0, before.stashes[stashId]?.[accountId] ?? 0))}.`);
      }
    }
  }
  // Apartar solo de lo libre (sin tocar lo de otros apartados ni lo de las tarjetas).
  if (draft.kind === "setAside" && draft.accountId) {
    // Las mensualidades a meses que aún no se cobran no están reservadas todavía.
    const deferred = deferredByCard(installmentPlans(snapshot.accounts, snapshot.movements, before.reversed, draft.date));
    const free = freeIn(snapshot.accounts, before, draft.accountId, deferred);
    if (draft.amountMinor > Math.max(0, free)) {
      return issue("INSUFFICIENT_FUNDS", "amountMinor", `No alcanza: libre en ${accounts.get(draft.accountId)?.name ?? "la cuenta"} hay ${formatMinor(Math.max(0, free))}.`);
    }
  }
  return null;
}

/**
 * Varios movimientos que se guardan juntos (pago dividido): cada uno se prueba
 * con los anteriores ya aplicados. Devuelve el primer problema y su posición.
 */
export function checkMovements(drafts: readonly MovementDraft[], snapshot: LedgerSnapshot): { index: number; issue: LedgerIssue } | null {
  const applied: Movement[] = [];
  for (const [index, draft] of drafts.entries()) {
    const issue = checkMovement(draft, { ...snapshot, movements: [...snapshot.movements, ...applied] });
    if (issue) return { index, issue };
    applied.push({ ...draft, id: `__candidate-${index}__`, createdAt: "" });
  }
  return null;
}
