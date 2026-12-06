import { stashedIn, type Balances } from "./balances";
import { checkCardSettings } from "./cards";
import type { Account, AccountKind, LedgerSettings } from "./types";

/**
 * Cuentas: efectivo, débito y tarjetas de crédito. Cada tarjeta dice con qué
 * débito se paga: lo que se debe se reserva ahí solo.
 */

export const ACCOUNT_NAME_MAX = 24;

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = { debit: "Débito", cash: "Efectivo", credit: "Tarjeta de crédito" };

/** Lo que se captura para crear o editar una cuenta (el tipo no cambia al editar). */
export interface AccountInput {
  /** Sin id = cuenta nueva. */
  id?: string;
  name: string;
  kind: AccountKind;
  /** Solo tarjetas. */
  cutoffDay?: number;
  paymentDays?: number;
  payFromAccountId?: string;
}

export interface AccountIssue {
  code: "INVALID_NAME" | "NAME_TAKEN" | "INVALID_SETTINGS" | "PROTECTED" | "NOT_EMPTY" | "IN_USE";
  field: "name" | "cutoffDay" | "paymentDays" | "payFromAccountId" | "form";
  message: string;
}

const normalize = (name: string) => name.trim().toLocaleLowerCase("es");

/** Reglas para crear o editar una cuenta. `accounts` son todas las existentes. */
export function checkAccount(input: AccountInput, accounts: readonly Account[]): AccountIssue | null {
  const name = input.name.trim();
  if (!name || name.length > ACCOUNT_NAME_MAX) return { code: "INVALID_NAME", field: "name", message: `Ponle un nombre (máximo ${ACCOUNT_NAME_MAX} caracteres).` };
  if (accounts.some((other) => other.id !== input.id && !other.archived && normalize(other.name) === normalize(name))) {
    return { code: "NAME_TAKEN", field: "name", message: "Ya hay una cuenta con ese nombre." };
  }
  if (input.kind === "credit") {
    const issue = checkCardSettings({ cutoffDay: input.cutoffDay ?? 0, paymentDays: input.paymentDays ?? 0 });
    if (issue) return { code: "INVALID_SETTINGS", field: issue.field as AccountIssue["field"], message: issue.message };
    const payFrom = accounts.find((account) => account.id === input.payFromAccountId);
    if (!payFrom || payFrom.archived || payFrom.kind !== "debit") return { code: "INVALID_SETTINGS", field: "payFromAccountId", message: "Elige la cuenta de débito con la que la pagas." };
  }
  return null;
}

/**
 * Archivar: solo vacía (sin saldo ni apartados, o una tarjeta sin deuda), que
 * no pague ninguna tarjeta ni reciba ingresos recurrentes, y siempre debe
 * quedar una cuenta de débito o efectivo.
 */
export function checkArchiveAccount(account: Account, accounts: readonly Account[], balances: Balances, settings: LedgerSettings): AccountIssue | null {
  if (settings.scheduled.some((schedule) => schedule.accountId === account.id)) {
    return { code: "IN_USE", field: "form", message: "Un pago programado usa esta cuenta: cámbialo en Programados primero." };
  }
  if (account.kind === "credit") {
    if ((balances.debt[account.id] ?? 0) !== 0) return { code: "NOT_EMPTY", field: "form", message: `Primero liquida ${account.name}: solo se archivan tarjetas sin deuda.` };
    return null;
  }
  if ((balances.accounts[account.id] ?? 0) !== 0) return { code: "NOT_EMPTY", field: "form", message: `Primero pasa el dinero de ${account.name} a otra cuenta (Retiro o depósito).` };
  if (stashedIn(balances, account.id) !== 0) return { code: "NOT_EMPTY", field: "form", message: "Tiene dinero apartado: sácalo del apartado antes de archivarla." };
  const card = accounts.find((other) => !other.archived && other.card?.payFromAccountId === account.id);
  if (card) return { code: "IN_USE", field: "form", message: `${card.name} se paga con esta cuenta: cámbiala en la tarjeta primero.` };
  if (!accounts.some((other) => other.id !== account.id && !other.archived && other.kind !== "credit")) {
    return { code: "PROTECTED", field: "form", message: "Necesitas al menos una cuenta de débito o efectivo." };
  }
  if (settings.recurringIncome.some((income) => income.accountId === account.id)) {
    return { code: "IN_USE", field: "form", message: "Un ingreso recurrente entra a esta cuenta: cámbialo en Ajustes antes de archivarla." };
  }
  return null;
}

/** "BBVA · débito"; si el nombre ya dice el tipo ("Efectivo"), solo el nombre. */
export function accountLabel(account: Account | undefined): string {
  if (!account) return "Cuenta desconocida";
  const kind = ACCOUNT_KIND_LABELS[account.kind];
  return account.name.toLocaleLowerCase("es") === kind.toLocaleLowerCase("es") ? account.name : `${account.name} · ${kind.toLocaleLowerCase("es")}`;
}

/** Orden para mostrar: efectivo, débito, tarjetas. */
export const ACCOUNT_KIND_ORDER: Record<AccountKind, number> = { cash: 0, debit: 1, credit: 2 };

export const sortAccounts = <T extends Account>(accounts: readonly T[]): T[] =>
  [...accounts].sort((a, b) => ACCOUNT_KIND_ORDER[a.kind] - ACCOUNT_KIND_ORDER[b.kind] || a.name.localeCompare(b.name, "es"));
