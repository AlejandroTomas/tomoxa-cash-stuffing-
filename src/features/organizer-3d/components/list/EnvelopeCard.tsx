"use client";

import type { CSSProperties } from "react";
import { AlertTriangle } from "lucide-react";
import { BUDGET_PERIOD_CURRENT, BUDGET_PERIOD_LABELS, type BudgetStatus } from "@/features/ledger/domain/budget";
import type { EnvelopePeriodSummary } from "@/features/ledger/domain/envelopePeriod";
import { formatMinor } from "@/features/ledger/domain/money";
import { envelopeColor } from "@/features/ledger/domain/palette";
import { cn } from "@/lib/utils";
import type { EnvelopeItem } from "../../domain/envelopeView";
import { ENVELOPE_ICONS } from "../envelopeIcons";

/** Tinta oscura para los colores claros (ámbar): azul marino, no negro. */
const DARK_INK = "#1a1f36";

/** Fondo, texto y sombra de color de una tarjeta de sobre (datos: iguales en ambos temas). */
export function cardSurface(hex: string): CSSProperties {
  const color = envelopeColor(hex);
  return {
    backgroundColor: color.hex,
    backgroundImage: [
      "radial-gradient(120% 90% at 100% 0%, rgb(255 255 255 / 0.28) 0%, transparent 55%)",
      "radial-gradient(90% 80% at 0% 100%, rgb(0 0 0 / 0.12) 0%, transparent 60%)",
      `linear-gradient(135deg, ${color.hex} 0%, ${color.to} 100%)`,
    ].join(", "),
    color: color.ink === "dark" ? DARK_INK : "#ffffff",
    boxShadow: `0 14px 28px -16px ${color.hex}, 0 2px 6px -2px rgb(0 0 0 / 0.12)`,
  };
}

interface EnvelopeCardProps {
  item: EnvelopeItem;
  summary: EnvelopePeriodSummary;
  budget?: BudgetStatus;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
}

/**
 * Un sobre como tarjeta: color vivo en degradado, "te queda" en grande y lo
 * gastado en el periodo. Las reservas de tarjeta muestran lo que debes.
 */
export function EnvelopeCard({ item, summary, budget, selected = false, onSelect, className }: EnvelopeCardProps) {
  const Icon = ENVELOPE_ICONS[item.icon];
  const overdrawn = summary.closingMinor < 0;
  const ratio = budget ? Math.min(1, budget.spentMinor / budget.amountMinor) : 0;
  return (
    <button
      type="button"
      data-envelope={item.id}
      aria-pressed={selected}
      aria-label={`${item.name}: ${item.card ? "apartado para pagar" : "te quedan"} ${formatMinor(summary.closingMinor)}${overdrawn ? " (sobregirado)" : ""}`}
      onClick={onSelect}
      style={cardSurface(item.color)}
      className={cn(
        "group/card relative isolate flex aspect-[1.586/1] w-full flex-col justify-between overflow-hidden rounded-3xl p-5 text-left outline-offset-[3px] select-none",
        "transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none",
        // Con contorno (no anillo): la sombra de color del sobre ocuparía el box-shadow.
        "focus-visible:outline-[3px] focus-visible:outline-ring",
        selected && "-translate-y-1 outline-[3px] outline-foreground/85",
        className,
      )}
    >
      {/* Arcos decorativos, como en las tarjetas de banco. */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -bottom-24 -z-10 size-56 rounded-full border-[18px] border-current opacity-[0.08]" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-4 -bottom-10 -z-10 size-28 rounded-full border-[10px] border-current opacity-[0.06]" />

      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/20 ring-1 ring-white/25">
            <Icon className="size-[1.125rem]" strokeWidth={2} />
          </span>
          <span className="truncate text-[0.95rem] font-semibold tracking-tight">{item.name}</span>
        </span>
        {overdrawn ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[0.7rem] font-semibold text-destructive">
            <AlertTriangle className="size-3" aria-hidden="true" /> Sobregirado
          </span>
        ) : (
          <span className="shrink-0 text-[0.7rem] font-medium tracking-[0.08em] uppercase opacity-75">{BUDGET_PERIOD_LABELS[summary.period]}</span>
        )}
      </span>

      <span className="flex flex-col gap-0.5">
        <span className="text-[0.7rem] font-medium tracking-[0.08em] uppercase opacity-75">{item.card ? "Apartado para pagar" : "Te queda"}</span>
        <span className="text-[1.75rem] leading-8 font-semibold tracking-tight tabular-nums">{formatMinor(summary.closingMinor)}</span>
      </span>

      <span className="flex items-end justify-between gap-3 text-xs">
        <span className="min-w-0 truncate opacity-85">
          {item.card ? (
            <>
              Debes <span className="font-semibold tabular-nums">{formatMinor(Math.round(item.card.debt * 100))}</span> en {item.card.name}
            </>
          ) : (
            <>
              Gastaste <span className="font-semibold tabular-nums">{formatMinor(summary.spentMinor)}</span> {BUDGET_PERIOD_CURRENT[summary.period]}
            </>
          )}
        </span>
        {budget && (
          <span className="flex w-16 shrink-0 flex-col gap-1" title={`Gastado de la meta: ${Math.round(ratio * 100)} %`}>
            <span className="h-1.5 overflow-hidden rounded-full bg-white/25">
              <span className={cn("block h-full rounded-full", budget.remainingMinor < 0 ? "bg-white" : "bg-white/85")} style={{ width: `${ratio * 100}%` }} />
            </span>
          </span>
        )}
      </span>
    </button>
  );
}
