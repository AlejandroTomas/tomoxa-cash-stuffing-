import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatTileProps {
  label: string;
  value: ReactNode;
  /** Línea de contexto ("de $12,000 este mes"). */
  hint?: ReactNode;
  /** Variación contra el periodo anterior (0.12 = +12 %). `upIsGood` decide el color. */
  change?: { ratio: number; upIsGood: boolean } | null;
  /** 0–1: barra de avance (presupuesto, uso). */
  progress?: number;
  tone?: "default" | "danger" | "warning" | "success";
  /** La cifra principal de la pantalla (más grande). */
  primary?: boolean;
  className?: string;
}

const percent = new Intl.NumberFormat("es-MX", { style: "percent", maximumFractionDigits: 0 });

/** Tile de métrica: nombre, cifra, variación con flecha y barra opcional. */
export function StatTile({ label, value, hint, change, progress, tone = "default", primary, className }: StatTileProps) {
  const up = change && change.ratio > 0;
  const good = change && (change.ratio === 0 || up === change.upIsGood);
  return (
    <div className={cn("flex flex-col gap-1 rounded-2xl bg-card p-4 shadow-card sm:p-5", className)}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          "font-semibold tracking-tight",
          primary ? "text-3xl" : "text-xl",
          tone === "danger" && "text-destructive",
          tone === "warning" && "text-warning",
          tone === "success" && "text-success",
        )}
      >
        {value}
      </p>
      {(hint || change) && (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {change && (
            <span className={cn("inline-flex items-center gap-0.5 font-medium tabular-nums", good ? "text-success" : "text-destructive")}>
              {up ? <ArrowUpRight className="size-3.5" aria-hidden="true" /> : <ArrowDownRight className="size-3.5" aria-hidden="true" />}
              {percent.format(Math.abs(change.ratio))}
            </span>
          )}
          {hint}
        </p>
      )}
      {progress !== undefined && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, progress) * 100)}>
          <div className={cn("h-full rounded-full", progress > 1 ? "bg-destructive" : "bg-foreground/70")} style={{ width: `${Math.min(1, Math.max(0, progress)) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
