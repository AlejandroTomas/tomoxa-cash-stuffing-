"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Choice {
  value: string;
  label: string;
  /** Línea chica debajo (saldo, deuda, lo que queda del tope). */
  detail?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

/**
 * Opciones en mosaico (radio): se eligen de un toque, sin abrir una lista.
 * `columns` en el teléfono; en pantallas anchas caben más.
 */
export function ChoiceTiles({
  label,
  labelId,
  choices,
  value,
  onChange,
  columns = 2,
  invalid,
  className,
}: {
  label?: string;
  labelId?: string;
  choices: readonly Choice[];
  value: string;
  onChange: (value: string) => void;
  columns?: 2 | 3;
  invalid?: boolean;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={labelId ? undefined : label} aria-labelledby={labelId} aria-invalid={invalid || undefined} className={cn("grid gap-2", columns === 3 ? "grid-cols-3" : "grid-cols-2", className)}>
      {choices.map((choice) => {
        const checked = choice.value === value;
        return (
          <button
            key={choice.value}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={choice.disabled}
            onClick={() => onChange(choice.value)}
            className={cn(
              "flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left outline-none transition-colors",
              "focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-45",
              checked ? "border-foreground bg-primary/15 dark:bg-primary/10" : "border-border hover:bg-fill",
              invalid && !checked && "border-destructive/50",
            )}
          >
            {choice.icon}
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-foreground">{choice.label}</span>
              {choice.detail !== undefined && <span className="block truncate text-xs text-muted-foreground tabular-nums">{choice.detail}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Píldoras chicas de una línea (atajos: "Toda la deuda", "Nómina", plazos de meses). */
export function Pills({ options, value, onChange, label }: { options: readonly { value: string; label: string }[]; value?: string; onChange: (value: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === undefined ? undefined : value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-8 rounded-full border px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:h-9",
            value === option.value ? "border-foreground bg-primary text-primary-foreground" : "border-border text-foreground/80 hover:bg-fill",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
