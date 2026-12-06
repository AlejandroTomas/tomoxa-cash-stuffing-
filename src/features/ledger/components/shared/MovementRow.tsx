"use client";

import { ArrowDownLeft, ArrowLeftRight, CreditCard, PiggyBank, Scale, Undo2 } from "lucide-react";
import { Amount } from "@/components/figures/Amount";
import { cn } from "@/lib/utils";
import { ACCOUNT_KIND_LABELS } from "../../domain/accounts";
import { splitParts } from "../../domain/details";
import type { Account, Category, Movement, Stash } from "../../domain/types";
import { parseLocalDate } from "@/utils/localDate";
import { formatDay } from "../format";
import { ACCOUNT_ICONS, CategoryBadge } from "./visuals";

export interface MovementNames {
  accounts: readonly Account[];
  categories: readonly Category[];
  stashes: readonly Stash[];
  movements: readonly Movement[];
  /** usuario → nombre visible. */
  members: Readonly<Record<string, string>>;
}

const accountName = ({ accounts }: MovementNames, id?: string) => accounts.find((account) => account.id === id)?.name ?? "";
const stashName = ({ stashes }: MovementNames, id?: string) => stashes.find((stash) => stash.id === id)?.name ?? "";

/** Con qué se pagó o a dónde fue, en pocas palabras: "Efectivo", "Visa · 6 MSI", "Débito → Efectivo". */
export function movementRoute(movement: Movement, names: MovementNames): string {
  switch (movement.kind) {
    case "income":
      return `Entró a ${accountName(names, movement.accountId)}`;
    case "expense": {
      const paidWith = splitParts(movement, names.movements)
        .map((part) => accountName(names, part.accountId))
        .join(" + ");
      const extra = movement.installments && movement.installments > 1 ? ` · ${movement.installments} MSI` : movement.stashId ? ` · de ${stashName(names, movement.stashId)}` : "";
      return `${paidWith}${extra}`;
    }
    case "setAside":
      return `${accountName(names, movement.accountId)} → ${stashName(names, movement.stashId)}`;
    case "release":
      return `${stashName(names, movement.stashId)} → ${accountName(names, movement.accountId)}`;
    case "adjustment": {
      const target = names.accounts.find((account) => account.id === movement.accountId);
      return target?.kind === "credit" ? `Deuda de ${target.name}` : `En ${target?.name ?? ""}`;
    }
    case "reversal":
      return "Cancelación";
    default:
      return `${accountName(names, movement.accountId)} → ${accountName(names, movement.toAccountId)}`;
  }
}

/** Monto total (un pago dividido suma sus partes). */
export const movementTotal = (movement: Movement, movements: readonly Movement[]) => splitParts(movement, movements).reduce((sum, part) => sum + part.amountMinor, 0);

const ICONS = { income: ArrowDownLeft, transfer: ArrowLeftRight, cardPayment: CreditCard, setAside: PiggyBank, release: PiggyBank, adjustment: Scale, reversal: Undo2 };

/** El cuadro de la izquierda: la categoría de un gasto o el tipo de movimiento. */
export function MovementIcon({ movement, names, size = "md" }: { movement: Movement; names: MovementNames; size?: "sm" | "md" | "lg" }) {
  if (movement.kind === "expense") {
    const category = names.categories.find((candidate) => candidate.id === movement.categoryId);
    return <CategoryBadge color={category?.color ?? "#1a1f36"} icon={category?.icon ?? "tag"} size={size} />;
  }
  const Icon = ICONS[movement.kind];
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center bg-fill text-muted-foreground", size === "sm" ? "size-7 rounded-md" : size === "lg" ? "size-11 rounded-xl" : "size-9 rounded-lg", movement.kind === "income" && "bg-success/12 text-success")}>
      <Icon className={size === "lg" ? "size-5" : "size-4"} strokeWidth={1.75} />
    </span>
  );
}

/** Signo con que se muestra el monto: + entra dinero, − sale; lo demás solo se mueve. Un ajuste: + subió, − bajó (en una tarjeta, la deuda). */
export const movementSign = (movement: Movement) =>
  movement.kind === "income" ? 1 : movement.kind === "expense" ? -1 : movement.kind === "adjustment" ? (movement.direction === "down" ? -1 : 1) : 0;

/** ¿El monto lleva "+" visible? (ingresos y ajustes hacia arriba). */
export const showsPlus = (movement: Movement) => movement.kind === "income" || movement.kind === "adjustment";

/** Con qué se pagó un gasto, en una palabra y con su ícono ("Efectivo", "Visa"), o null si es dividido. */
function paidWith(movement: Movement, names: MovementNames) {
  if (movement.kind !== "expense" || movement.splitId) return null;
  const account = names.accounts.find((candidate) => candidate.id === movement.accountId);
  if (!account) return null;
  return { icon: ACCOUNT_ICONS[account.kind], label: account.kind === "credit" ? account.name : ACCOUNT_KIND_LABELS[account.kind] };
}

interface MovementRowProps {
  movement: Movement;
  names: MovementNames;
  cancelled?: boolean;
  /** Fecha en el renglón (no hace falta si la lista va agrupada por día). */
  showDate?: boolean;
  /** Tocar el renglón abre su detalle. */
  onSelect?: () => void;
}

/**
 * Un movimiento en una lista, pensado para leerse en el teléfono: el concepto
 * grande, debajo en qué (categoría) y con qué (ícono de la cuenta), y a la
 * derecha la cifra con quién lo registró. Tocarlo abre el detalle.
 */
export function MovementRow({ movement, names, cancelled, showDate = true, onSelect }: MovementRowProps) {
  const author = movement.createdBy ? (names.members[movement.createdBy] ?? movement.createdBy) : null;
  const category = movement.kind === "expense" ? (names.categories.find((candidate) => candidate.id === movement.categoryId)?.name ?? "Sin categoría") : null;
  const method = paidWith(movement, names);
  const total = movementTotal(movement, names.movements);
  const income = movement.kind === "income";
  const detail = [showDate ? formatDay(movement.date) : null, category && category !== movement.concept ? category : null, method ? null : movementRoute(movement, names)].filter(Boolean).join(" · ");
  const MethodIcon = method?.icon;

  const body = (
    <>
      <MovementIcon movement={movement} names={names} size="lg" />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-[0.9375rem] leading-5 font-semibold text-foreground", cancelled && "font-medium text-muted-foreground line-through")}>{movement.concept}</p>
        {/* Una sola línea que se corta al final (nunca a la mitad de la fecha). */}
        <p className="mt-0.5 truncate text-[0.8125rem] leading-5 text-muted-foreground">
          {detail}
          {method && MethodIcon && (
            <>
              {detail && " · "}
              <MethodIcon className="mr-1 inline size-3.5 align-[-0.15em]" strokeWidth={1.75} aria-hidden="true" />
              {method.label}
            </>
          )}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Amount
          minor={total * (movementSign(movement) || 1)}
          signed={showsPlus(movement)}
          size="sm"
          tone={cancelled ? "muted" : "default"}
          className={cn("[--cifra-size:1.45rem]", cancelled && "line-through", income && !cancelled && "text-success")}
        />
        {cancelled ? <span className="text-xs text-muted-foreground">Cancelado</span> : author && <span className="text-xs text-muted-foreground">{author}</span>}
      </div>
    </>
  );

  if (!onSelect) return <div className="flex items-center gap-3 py-3">{body}</div>;
  return (
    <button
      type="button"
      onClick={onSelect}
      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-3 text-left outline-none transition-colors hover:bg-fill/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:bg-fill-strong"
    >
      {body}
    </button>
  );
}

const weekdayFormat = new Intl.DateTimeFormat("es-MX", { weekday: "long" });

/** Encabezado de un día en una lista: "Hoy", "Ayer" o "Jueves 4 dic". */
export function dayHeading(iso: string, today: string): string {
  if (iso === today) return "Hoy";
  const yesterday = new Date(parseLocalDate(today).getTime() - 86_400_000);
  if (parseLocalDate(iso).toDateString() === yesterday.toDateString()) return "Ayer";
  const weekday = weekdayFormat.format(parseLocalDate(iso));
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${formatDay(iso)}`;
}

/** Movimientos ya ordenados → grupos por día (en el mismo orden). */
export function groupByDay<T extends { date: string }>(items: readonly T[]): { date: string; items: T[] }[] {
  const groups: { date: string; items: T[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last?.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }
  return groups;
}
