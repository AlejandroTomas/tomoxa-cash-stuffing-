"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { COLORS, gradientFor, inkFor } from "../../domain/palette";

/** Los colores de la paleta, uno por botón (radio). */
export function ColorPicker({ value, onChange, label = "Color" }: { value: string; onChange: (hex: string) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {COLORS.map((color) => {
        const checked = value.toLowerCase() === color.hex;
        return (
          <button
            key={color.hex}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={color.name}
            onClick={() => onChange(color.hex)}
            className={cn("grid size-8 place-items-center rounded-full outline-none ring-offset-2 ring-offset-background transition-shadow focus-visible:ring-[3px] focus-visible:ring-ring/50", checked && "ring-2 ring-foreground")}
            style={{ background: gradientFor(color.hex), color: inkFor(color.hex) }}
          >
            {checked && <Check className="size-4" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
