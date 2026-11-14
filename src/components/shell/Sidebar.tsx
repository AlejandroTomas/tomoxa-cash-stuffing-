"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { activeHref, type NavSection } from "./types";

interface SidebarProps {
  sections: readonly NavSection[];
  pathname: string;
  brand: ReactNode;
  footer?: ReactNode;
  /** Al navegar (en celular cierra la hoja). */
  onNavigate?: () => void;
}

/**
 * Menú lateral agrupado (como Finder): etiqueta de grupo en mayúsculas y sus
 * entradas. La activa lleva relleno y un indicador de 2 px en el borde izquierdo,
 * siempre (también en las rutas hijas, p. ej. Movimientos → Importar).
 */
export function Sidebar({ sections, pathname, brand, footer, onNavigate }: SidebarProps) {
  const active = activeHref(sections, pathname);
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[52px] shrink-0 items-center px-4">{brand}</div>
      <nav aria-label="Secciones" className="flex-1 overflow-y-auto px-3 pb-4">
        {sections.map((section) => (
          <div key={section.id} className="pt-3 first:pt-1">
            <p className="px-2 pb-1 text-[0.6875rem] font-semibold tracking-[0.04em] text-muted-foreground uppercase">{section.label}</p>
            <ul className="space-y-0.5">
              {section.items.map(({ href, label, icon: Icon, badge }) => {
                const current = href === active;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "relative flex h-8 items-center gap-2.5 rounded-lg px-2 text-sm text-foreground outline-none transition-colors hover:bg-fill focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:h-11 pointer-coarse:text-[0.95rem]",
                        current && "bg-fill-selected font-semibold hover:bg-fill-selected",
                      )}
                    >
                      {current && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-gradient-brand" />}
                      <Icon className={cn("size-4 shrink-0 pointer-coarse:size-5", current ? "text-foreground" : "text-muted-foreground")} strokeWidth={1.75} aria-hidden="true" />
                      <span className="flex-1 truncate">{label}</span>
                      {badge ? (
                        <span className="flex min-w-5 items-center justify-center gap-1 rounded-full bg-fill px-1.5 text-[0.6875rem] font-semibold tabular-nums" aria-label={`${badge} pendientes`}>
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-chart-3" />
                          {badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {footer && <div className="shrink-0 border-t border-divider p-3">{footer}</div>}
    </div>
  );
}
