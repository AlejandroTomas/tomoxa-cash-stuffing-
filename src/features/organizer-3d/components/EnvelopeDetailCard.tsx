"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ArrowLeftRight, FolderOpen, Gauge, ReceiptText, ChevronLeft, ChevronRight, CircleDollarSign, Clock3, Ellipsis, Landmark, Mails, Pencil, Plus, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { gradientFor, inkFor } from "@/features/ledger/domain/palette";
import type { MoneyBreakdown } from "@/features/ledger/domain/balances";
import { BUDGET_PERIOD_ADJECTIVES, BUDGET_PERIOD_LABELS, budgetGoal, type BudgetStatus } from "@/features/ledger/domain/budget";
import type { EnvelopeActivity } from "../domain/document";
import { parseLocalDate } from "@/utils/localDate";
import type { EnvelopeItem } from "../domain/envelopeView";
import type { Stage } from "../domain/organizerView";
import { ENVELOPE_ICONS } from "./envelopeIcons";

const amountFormat = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" });

/** "$ 1,800.00" (con espacio, como en el diseño); negativos "−$ 100.00". */
export const formatAmount = (amount: number) => `${amount < 0 ? "−" : ""}$ ${amountFormat.format(Math.abs(amount))}`;

/** Fecha ISO local (YYYY-MM-DD) → "6 oct 2026". */
export function formatShortDate(iso: string): string {
  return dateFormat.format(parseLocalDate(iso)).replace(/\./g, "");
}

interface EnvelopeDetailCardProps {
  item: EnvelopeItem;
  /** Todos los sobres (para el indicador de posición). */
  envelopes: readonly EnvelopeItem[];
  activity: EnvelopeActivity;
  /** Presupuesto del periodo actual (si el sobre tiene). */
  budget?: BudgetStatus;
  /** Solo en Disponible: de dónde sale su saldo (tu dinero − lo apartado en sobres). */
  breakdown?: MoneyBreakdown;
  /** Propone apartar en el sobre lo que falta para su presupuesto. */
  onFund: (amountMinor: number) => void;
  onMoveMoney: () => void;
  onRecord: () => void;
  onEdit: () => void;
  onArchive: () => void;
  stage: Stage;
  busy: boolean;
  /** Saca el sobre ya abierto para ver sus documentos. */
  onOpenEnvelope: () => void;
  onStep: (direction: -1 | 1) => void;
  onBack: () => void;
  className?: string;
}

export const glass = "border border-card/70 bg-card/60 shadow-xl shadow-foreground/5 backdrop-blur-xl";

/** Tarjeta de vidrio con el detalle del sobre seleccionado. */
export function EnvelopeDetailCard({ item, envelopes, activity, budget, breakdown, onFund, onMoveMoney, onRecord, onEdit, onArchive, stage, busy, onOpenEnvelope, onStep, onBack, className }: EnvelopeDetailCardProps) {
  const reduceMotion = useReducedMotion();
  const Icon = ENVELOPE_ICONS[item.icon];
  const index = envelopes.findIndex((envelope) => envelope.id === item.id);
  const overdrawn = item.amount < 0;

  return (
    <section aria-label={`Detalle de ${item.name}`} className={cn("rounded-[1.75rem] p-5 lg:p-6", glass, className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={item.id}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
        >
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className="grid size-16 shrink-0 place-items-center rounded-2xl shadow-lg"
              style={{ backgroundImage: gradientFor(item.color), color: inkFor(item.color), boxShadow: `0 10px 24px -8px ${item.color}` }}
            >
              <Icon className="size-8" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{item.name}</h2>
              <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{item.description}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Más opciones" className="-mt-1 -mr-1 shrink-0 rounded-full bg-card/80">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled={busy || stage === "closed"} onSelect={onBack}>
                  Atrás
                </DropdownMenuItem>
                <DropdownMenuItem disabled={busy} onSelect={onArchive}>
                  Archivar sobre
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className={cn("text-4xl font-semibold tracking-tight tabular-nums lg:text-[2.6rem]", overdrawn ? "text-destructive" : "text-foreground")}>{formatAmount(item.amount)}</p>
            {overdrawn && (
              <Badge variant="destructive">
                <AlertTriangle aria-hidden="true" /> Sobregirado
              </Badge>
            )}
          </div>

          <dl className="mt-4 divide-y divide-border/70 rounded-2xl border border-card/70 bg-card/70 px-4 text-sm">
            {breakdown ? (
              <BreakdownRows breakdown={breakdown} />
            ) : (
              <div className="flex items-center gap-3 py-3">
                <CircleDollarSign className="size-4.5 text-muted-foreground" aria-hidden="true" />
                <dt className="flex-1 text-foreground/80">Total en sobre</dt>
                <dd className={cn("font-medium tabular-nums", overdrawn ? "text-destructive" : "text-foreground")}>{formatAmount(item.amount)}</dd>
              </div>
            )}
            <div className="flex items-center gap-3 py-3">
              <Plus className="size-4.5 rounded-sm border border-muted-foreground/60 p-px text-muted-foreground" aria-hidden="true" />
              <dt className="flex-1 text-foreground/80">Movimientos</dt>
              <dd className="font-medium text-foreground tabular-nums">{activity.movements}</dd>
            </div>
            <div className="flex items-center gap-3 py-3">
              <Clock3 className="size-4.5 text-muted-foreground" aria-hidden="true" />
              <dt className="flex-1 text-foreground/80">Último movimiento</dt>
              <dd className="font-medium text-foreground tabular-nums">{activity.lastMovement ? formatShortDate(activity.lastMovement) : "—"}</dd>
            </div>
            {budget && <BudgetRow budget={budget} busy={busy} onFund={onFund} />}
          </dl>
        </motion.div>
      </AnimatePresence>

      <Button
        className="mt-5 h-14 w-full rounded-2xl text-base font-semibold shadow-lg shadow-primary/30 [&_svg:not([class*='size-'])]:size-5"
        disabled={busy}
        onClick={onOpenEnvelope}
      >
        <FolderOpen />
        Abrir sobre
      </Button>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Button variant="outline" className="h-12 rounded-2xl border-card/70 bg-card/70 px-2" disabled={busy} onClick={onRecord}>
          <ReceiptText /> Registrar
        </Button>
        <Button variant="outline" className="h-12 rounded-2xl border-card/70 bg-card/70 px-2" disabled={busy} onClick={onMoveMoney}>
          <ArrowLeftRight /> Mover
        </Button>
        <Button variant="outline" className="h-12 rounded-2xl border-card/70 bg-card/70 px-2" disabled={busy} onClick={onEdit}>
          <Pencil /> Editar
        </Button>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Sobre anterior" disabled={busy} onClick={() => onStep(-1)} className="rounded-full">
            <ChevronLeft />
          </Button>
          <span className="flex items-center gap-1.5" aria-label={`Sobre ${index + 1} de ${envelopes.length}`} role="img">
            {envelopes.map((envelope) => (
              <span
                key={envelope.id}
                className={cn("h-1.5 rounded-full bg-foreground/25 transition-all", envelope.id === item.id ? "w-4 bg-foreground/70" : "w-1.5")}
              />
            ))}
          </span>
          <Button variant="ghost" size="icon" aria-label="Sobre siguiente" disabled={busy} onClick={() => onStep(1)} className="rounded-full">
            <ChevronRight />
          </Button>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Atrás"
          disabled={busy || stage === "closed"}
          onClick={onBack}
          className="rounded-full bg-card/80 shadow-sm"
        >
          <RotateCcw />
        </Button>
      </div>
    </section>
  );
}

const pesos = (minor: number) => formatAmount(minor / 100);

/**
 * Disponible no es todo tu dinero: es lo que todavía no repartes. Tu dinero
 * (débito + efectivo) = lo apartado en los sobres + lo que queda aquí.
 */
export function BreakdownRows({ breakdown }: { breakdown: MoneyBreakdown }) {
  const negative = breakdown.unassignedMinor < 0;
  return (
    <>
      <div className="py-3">
        <div className="flex items-center gap-3">
          <Landmark className="size-4.5 text-muted-foreground" aria-hidden="true" />
          <dt className="flex-1 text-foreground/80">Tu dinero</dt>
          <dd className="font-medium text-foreground tabular-nums">{pesos(breakdown.totalMinor)}</dd>
        </div>
        {breakdown.accounts.length > 0 && (
          <div className="mt-2 pl-7.5">
            <p className="text-xs text-muted-foreground">Deberías tener (compáralo con tu cartera y tu banco):</p>
            <ul className="mt-1 space-y-0.5 text-sm" aria-label="Lo que deberías tener en cada cuenta">
              {breakdown.accounts.map((account) => (
                <li key={account.id} className="flex justify-between gap-3">
                  <span className="truncate text-foreground/80">{account.name}</span>
                  <span className={cn("font-medium tabular-nums", account.amountMinor < 0 ? "text-destructive" : "text-foreground")}>{pesos(account.amountMinor)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex items-center gap-3 py-3">
        <Mails className="size-4.5 text-muted-foreground" aria-hidden="true" />
        <dt className="flex-1 text-foreground/80">
          Apartado en sobres
          <span className="block text-xs text-muted-foreground">Incluye lo reservado para tus tarjetas</span>
        </dt>
        <dd className="font-medium text-foreground tabular-nums">− {pesos(breakdown.assignedMinor)}</dd>
      </div>
      <div className="flex items-center gap-3 py-3">
        <CircleDollarSign className="size-4.5 text-muted-foreground" aria-hidden="true" />
        <dt className="flex-1 font-medium text-foreground">Sin repartir</dt>
        <dd className={cn("font-semibold tabular-nums", negative ? "text-destructive" : "text-foreground")}>= {pesos(breakdown.unassignedMinor)}</dd>
      </div>
      <p className="py-3 text-xs leading-snug text-muted-foreground">
        Al apartar en un sobre baja Disponible; al gastar desde ese sobre bajan el sobre y la cuenta con la que pagaste, no Disponible.
      </p>
    </>
  );
}

/** Gastado contra presupuesto en el periodo, con barra y atajo para apartar lo que falta. */
function BudgetRow({ budget, busy, onFund }: { budget: BudgetStatus; busy: boolean; onFund: (amountMinor: number) => void }) {
  const over = budget.remainingMinor < 0;
  const ratio = Math.min(1, budget.spentMinor / budget.amountMinor);
  return (
    <div className="py-3">
      <div className="flex items-center gap-3">
        <Gauge className="size-4.5 text-muted-foreground" aria-hidden="true" />
        <dt className="flex-1 text-foreground/80">Meta {BUDGET_PERIOD_ADJECTIVES[budget.period]}</dt>
        <dd className="font-medium text-foreground tabular-nums">
          {pesos(budget.spentMinor)} <span className="font-normal text-muted-foreground">de {pesos(budget.amountMinor)}</span>
        </dd>
      </div>
      <div
        role="progressbar"
        aria-label="Gastado del presupuesto"
        aria-valuemin={0}
        aria-valuemax={budget.amountMinor / 100}
        aria-valuenow={Math.min(budget.spentMinor, budget.amountMinor) / 100}
        className="mt-2 ml-7.5 h-1.5 overflow-hidden rounded-full bg-foreground/10"
      >
        <div className={cn("h-full rounded-full transition-[width]", over ? "bg-destructive" : ratio >= 0.85 ? "bg-warning" : "bg-link")} style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="mt-1.5 ml-7.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <span className={cn("tabular-nums", over ? "text-destructive" : "text-muted-foreground")}>
          {budgetGoal(budget).text} · {BUDGET_PERIOD_LABELS[budget.period]} hasta el {formatShortDate(budget.end).replace(/ \d{4}$/, "")}
        </span>
        {budget.toFundMinor > 0 && (
          <button type="button" disabled={busy} onClick={() => onFund(budget.toFundMinor)} className="font-medium text-link underline-offset-2 hover:underline disabled:opacity-50">
            Apartar {pesos(budget.toFundMinor)}
          </button>
        )}
      </div>
    </div>
  );
}
