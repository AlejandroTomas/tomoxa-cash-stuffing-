import type { LucideIcon } from "lucide-react";

/** Una entrada del menú lateral. `match` = rutas hijas que la dejan activa (una ficha, "importar"). */
export interface NavItem {
  href: string;
  label: string;
  /** Nombre corto para la barra inferior del teléfono ("Dinero"). */
  shortLabel?: string;
  icon: LucideIcon;
  /** Número de pendientes (punto con cifra). */
  badge?: number;
}

/** Un grupo del menú (GENERAL, DINERO…): encabezado fijo con sus entradas. */
export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

/** Una acción o destino de la paleta ⌘K. */
export interface PaletteItem {
  id: string;
  group: "Ir a" | "Acciones";
  label: string;
  description?: string;
  icon: LucideIcon;
  keywords?: string;
  run: () => void;
}

/** La entrada activa: la de ruta más larga que contiene a `pathname`. */
export function activeHref(sections: readonly NavSection[], pathname: string): string | null {
  const hrefs = sections.flatMap((section) => section.items.map((item) => item.href));
  const matches = hrefs.filter((href) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)));
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}
