"use client";

import { useId } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Con `href`, la opción navega (pestañas de ruta). */
  href?: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange?: (value: T) => void;
  label: string;
  className?: string;
  size?: "sm" | "md";
}

/**
 * Riel segmentado: la opción activa es una píldora que recorre el riel hasta la
 * nueva (sin animar con "reducir movimiento"). Si no caben, se desplaza en horizontal.
 */
export function SegmentedControl<T extends string>({ options, value, onChange, label, className, size = "md" }: SegmentedControlProps<T>) {
  const layoutId = useId();
  const reduce = useReducedMotion();
  return (
    <div role="tablist" aria-label={label} className={cn("inline-flex max-w-full overflow-x-auto rounded-full bg-fill p-0.5", className)}>
      {options.map((option) => {
        const active = option.value === value;
        const inner = (
          <>
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 38 }}
                className="absolute inset-0 rounded-full bg-card shadow-card"
                aria-hidden="true"
              />
            )}
            <span className="relative">{option.label}</span>
          </>
        );
        const classes = cn(
          "relative shrink-0 rounded-full font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
          size === "sm" ? "h-7 px-3 text-xs" : "h-8 px-3.5 text-sm pointer-coarse:h-10",
          active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
        );
        return option.href ? (
          <Link key={option.value} href={option.href} role="tab" aria-selected={active} className={classes}>
            {inner}
          </Link>
        ) : (
          <button key={option.value} type="button" role="tab" aria-selected={active} onClick={() => onChange?.(option.value)} className={classes}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}
