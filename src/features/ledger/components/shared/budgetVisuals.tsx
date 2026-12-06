import { cn } from "@/lib/utils";
import type { ByMethod } from "../../domain/budget";
import { formatMinor } from "../../domain/money";

/** "Efectivo $90 · Tarjeta $450" (solo las formas de pago que se usaron). */
export function methodLine(byMethod: ByMethod): string {
  const parts = [
    ["Efectivo", byMethod.cash],
    ["Débito", byMethod.debit],
    ["Tarjeta", byMethod.credit],
  ] as const;
  return parts
    .filter(([, value]) => value > 0)
    .map(([label, value]) => `${label} ${formatMinor(value)}`)
    .join(" · ");
}

/** Barra de avance de un tope: tinta hasta 85 %, ámbar cerca del tope y rojo si te pasaste. */
export function BudgetBar({ ratio, className, onInk = false }: { ratio: number; className?: string; onInk?: boolean }) {
  return (
    <div className={cn("h-2 overflow-hidden rounded-full", onInk ? "bg-ink-card-foreground/15" : "bg-fill-strong", className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, ratio) * 100)}>
      <div className={cn("h-full rounded-full transition-[width]", ratio > 1 ? "bg-destructive" : onInk ? "bg-primary" : ratio >= 0.85 ? "bg-warning" : "bg-foreground/75")} style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }} />
    </div>
  );
}
