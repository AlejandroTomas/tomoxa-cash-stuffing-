import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Cifras resaltadas: montos que se tienen que leer de un vistazo, sobre todo en
 * el teléfono. Tres decisiones:
 *
 * 1. **Resalta la letra, no el color**: Big Shoulders 900 condensada (`cifra`).
 * 2. **La unidad va chica** ("$" y los centavos): el número salta solo.
 * 3. **El color significa "mira esto"**: `marca` es el acento amarillo (marcatextos
 *    en claro, amarillo en oscuro) y va en la cifra principal de la pantalla;
 *    `danger` lo que falta o te pasaste; `warning` lo que pide atención. Lo que
 *    está bien no se pinta.
 */
export type AmountTone = "default" | "muted" | "marca" | "danger" | "warning";
export type AmountSize = "sm" | "md" | "lg" | "xl";

const SIZE: Record<AmountSize, string> = { sm: "cifra-sm", md: "", lg: "cifra-lg", xl: "cifra-xl" };
const TONE: Record<AmountTone, string> = {
  default: "text-foreground",
  muted: "text-muted-foreground",
  marca: "marca text-foreground",
  danger: "text-destructive",
  warning: "text-warning",
};

const integer = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

interface AmountProps {
  /** Centavos (con signo). */
  minor: number;
  size?: AmountSize;
  tone?: AmountTone;
  /** Mostrar los centavos aunque sean ".00". */
  cents?: boolean;
  /** "+" en positivos (ingresos). */
  signed?: boolean;
  className?: string;
}

/** "$ 1,234.50" con el "$" y ".50" chicos. Negativos con "−". */
export function Amount({ minor, size = "md", tone = "default", cents = false, signed = false, className }: AmountProps) {
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const fraction = abs % 100;
  const sign = minor < 0 ? "−" : signed && minor > 0 ? "+" : "";
  return (
    <span className={cn("cifra inline-flex w-fit items-baseline whitespace-nowrap", SIZE[size], TONE[tone], className)}>
      {sign && <span>{sign}</span>}
      <span className="cifra-unidad mr-[0.08em]">$</span>
      <span>{integer.format(whole)}</span>
      {(cents || fraction !== 0) && <span className="cifra-unidad">.{String(fraction).padStart(2, "0")}</span>}
    </span>
  );
}

export interface AmountRow {
  key: string;
  label: ReactNode;
  /** Centavos, o un nodo ya armado. */
  value: number | ReactNode;
  tone?: AmountTone;
  /** "+", "−" o "=" antes de la etiqueta (una cuenta que se lee de arriba abajo). */
  sign?: "+" | "−" | "=";
  /** Línea divisoria antes (p. ej. antes de un total). */
  dividerBefore?: boolean;
  /** Renglón de total: cifra más grande. */
  total?: boolean;
  hint?: ReactNode;
}

/**
 * Lo importante de una tarjeta para leerlo de un vistazo: renglones con el
 * concepto a la izquierda y la cifra a la derecha, línea antes del total.
 */
export function AmountPanel({ rows, className }: { rows: readonly AmountRow[]; className?: string }) {
  return (
    <dl className={cn("flex flex-col gap-2 rounded-xl bg-fill px-4 py-3", className)}>
      {rows.map((row) => (
        <Fragment key={row.key}>
          {row.dividerBefore && <div className="border-t border-divider" role="presentation" />}
          <div className="flex items-baseline justify-between gap-3">
            <dt className={cn("min-w-0 text-sm", row.total ? "font-semibold text-foreground" : "text-muted-foreground")}>
              {row.sign && <span className="inline-block w-3.5 text-foreground/70">{row.sign}</span>}
              {row.label}
              {row.hint && <span className="block text-xs font-normal text-muted-foreground">{row.hint}</span>}
            </dt>
            <dd className="shrink-0 text-right">{typeof row.value === "number" ? <Amount minor={row.value} size={row.total ? "md" : "sm"} tone={row.tone} /> : row.value}</dd>
          </div>
        </Fragment>
      ))}
    </dl>
  );
}
