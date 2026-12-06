import { parseLocalDate } from "@/utils/localDate";
import { accountLabel } from "./accounts";
import { isInstallmentPurchase } from "./balances";
import { installmentAmount, installmentCutoffs } from "./installments";
import { formatMinor } from "./money";
import type { Account, Category, Movement, MovementKind, Stash } from "./types";

/** Nombre de cada tipo de movimiento. */
export const MOVEMENT_KIND_LABELS: Record<MovementKind, string> = {
  income: "Ingreso",
  expense: "Gasto",
  transfer: "Retiro o depósito",
  cardPayment: "Pago de tarjeta",
  setAside: "Apartar",
  release: "Sacar de apartado",
  adjustment: "Ajuste de conteo",
  reversal: "Cancelación",
};

/** Un renglón del detalle de un movimiento ("Pagado con" → "Nu · tarjeta de crédito"). */
export interface MovementDetail {
  label: string;
  value: string;
}

export interface DetailContext {
  accounts: readonly Account[];
  categories: readonly Category[];
  stashes: readonly Stash[];
  movements: readonly Movement[];
}

const dayFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
const day = (iso: string) => dayFormat.format(parseLocalDate(iso)).replace(/\./g, "");

/** Partes de un pago dividido (incluida la propia), en el orden en que se registraron. */
export const splitParts = (movement: Movement, movements: readonly Movement[]) => (movement.splitId ? movements.filter((other) => other.splitId === movement.splitId) : [movement]);

/** De dónde salió y a dónde fue el dinero, en palabras, para el detalle de un movimiento. */
export function movementDetails(movement: Movement, { accounts, categories, stashes, movements }: DetailContext): MovementDetail[] {
  const account = (id?: string) => accountLabel(accounts.find((candidate) => candidate.id === id));
  const category = (id?: string) => categories.find((candidate) => candidate.id === id)?.name ?? "Sin categoría";
  const stash = (id?: string) => stashes.find((candidate) => candidate.id === id)?.name ?? "Apartado desconocido";
  const details: MovementDetail[] = [];
  const add = (label: string, value: string) => details.push({ label, value });

  switch (movement.kind) {
    case "income":
      add("Entró a", account(movement.accountId));
      break;
    case "expense": {
      add("Categoría", category(movement.categoryId));
      const parts = splitParts(movement, movements);
      if (parts.length > 1) {
        add("Pago dividido", parts.map((part) => `${accounts.find((candidate) => candidate.id === part.accountId)?.name ?? "?"} ${formatMinor(part.amountMinor)}`).join(" + "));
      } else {
        add("Pagado con", account(movement.accountId));
      }
      if (movement.stashId) add("Salió del apartado", stash(movement.stashId));
      const paidWith = accounts.find((candidate) => candidate.id === movement.accountId);
      if (isInstallmentPurchase(movement)) {
        const months = movement.installments ?? 1;
        add("Meses sin intereses", `${months} × ${formatMinor(installmentAmount(movement.amountMinor, months, 1))}`);
        if (paidWith?.card) add("Primera mensualidad", `corte del ${day(installmentCutoffs(movement.date, paidWith.card.cutoffDay, 1)[0])}`);
      } else if (parts.length === 1 && paidWith?.card) {
        add("Se reserva en", account(paidWith.card.payFromAccountId));
      }
      break;
    }
    case "transfer":
      add("Sale de", account(movement.accountId));
      add("Entra a", account(movement.toAccountId));
      break;
    case "cardPayment":
      add("Pagado desde", account(movement.accountId));
      add("Tarjeta", accounts.find((candidate) => candidate.id === movement.toAccountId)?.name ?? "Tarjeta desconocida");
      break;
    case "setAside":
      add("De lo libre en", account(movement.accountId));
      add("Al apartado", stash(movement.stashId));
      break;
    case "release":
      add("Del apartado", stash(movement.stashId));
      add("Vuelve libre a", account(movement.accountId));
      break;
    case "adjustment": {
      const target = accounts.find((candidate) => candidate.id === movement.accountId);
      add(target?.kind === "credit" ? "Deuda de" : "En", account(movement.accountId));
      add("Ajuste", target?.kind === "credit" ? (movement.direction === "down" ? "Debías menos" : "Debías más") : movement.direction === "down" ? "Había menos" : "Había más");
      break;
    }
    case "reversal": {
      const original = movements.find((candidate) => candidate.id === movement.reversalOf);
      add("Cancela", original ? `${original.concept} (${day(original.date)})` : "Movimiento desconocido");
      break;
    }
  }
  return details;
}
