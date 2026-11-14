"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CreditCard, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { splitParts } from "../../domain/details";
import { formatMinor } from "../../domain/money";
import type { Account, Envelope, Movement } from "../../domain/types";
import { formatDay, MOVEMENT_LABELS } from "../format";

export interface MovementNames {
  accounts: readonly Account[];
  envelopes: readonly Envelope[];
  movements: readonly Movement[];
  /** usuario → nombre visible. */
  members: Readonly<Record<string, string>>;
}

const nameIn = ({ accounts, envelopes }: MovementNames, id?: string) => accounts.find((account) => account.id === id)?.name ?? envelopes.find((envelope) => envelope.id === id)?.name ?? "";

/** "Semana · BBVA + Efectivo · 3 MSI", "Débito → Disponible"… */
export function movementRoute(movement: Movement, names: MovementNames): string {
  switch (movement.kind) {
    case "income":
      return `${nameIn(names, movement.accountId)} → ${nameIn(names, movement.envelopeId)}`;
    case "expense": {
      const paidWith = splitParts(movement, names.movements)
        .map((part) => nameIn(names, part.accountId))
        .join(" + ");
      return `${nameIn(names, movement.envelopeId)} · ${paidWith}${movement.installments && movement.installments > 1 ? ` · ${movement.installments} MSI` : ""}`;
    }
    default:
      return `${nameIn(names, movement.accountId ?? movement.envelopeId)} → ${nameIn(names, movement.toAccountId ?? movement.toEnvelopeId)}`;
  }
}

/** Monto total (un pago dividido suma sus partes). */
export const movementTotal = (movement: Movement, movements: readonly Movement[]) => splitParts(movement, movements).reduce((sum, part) => sum + part.amountMinor, 0);

const ICONS = { income: ArrowDownLeft, expense: ArrowUpRight, assignment: ArrowLeftRight, accountTransfer: ArrowLeftRight, cardPayment: CreditCard, reversal: Undo2 };

/** Renglón compacto de un movimiento (resumen, listas cortas). */
export function MovementRow({ movement, names, cancelled }: { movement: Movement; names: MovementNames; cancelled?: boolean }) {
  const Icon = ICONS[movement.kind];
  const author = movement.createdBy ? (names.members[movement.createdBy] ?? movement.createdBy) : null;
  const sign = movement.kind === "income" ? "+" : movement.kind === "expense" ? "−" : "";
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-fill text-muted-foreground">
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-medium", cancelled && "text-muted-foreground line-through")}>{movement.concept}</p>
        <p className="truncate text-xs text-muted-foreground">
          {MOVEMENT_LABELS[movement.kind]} · {formatDay(movement.date)} · {movementRoute(movement, names)}
          {author && ` · ${author}`}
        </p>
      </div>
      <span className={cn("shrink-0 text-sm font-semibold tabular-nums", movement.kind === "income" && "text-success", cancelled && "text-muted-foreground line-through")}>
        {sign}
        {formatMinor(movementTotal(movement, names.movements))}
      </span>
    </div>
  );
}
