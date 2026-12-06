"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Ellipsis, type LucideIcon } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { activeHref, type NavItem, type NavSection } from "./types";

export interface BottomNavAction {
  label: string;
  /** Lo que lee el lector de pantalla ("Registrar gasto"). */
  ariaLabel: string;
  icon: LucideIcon;
  onClick: () => void;
}

interface BottomNavProps {
  sections: readonly NavSection[];
  /** Las pestañas, por `href`: 2 a la izquierda del botón y 1 a la derecha (la última es "Más", con lo demás). */
  tabs: readonly [string, string, string];
  action: BottomNavAction;
  pathname: string;
}

/**
 * Al escribir en la página el teclado ocupa la pantalla: la barra se esconde
 * (como en Android). Los campos de una hoja o diálogo no cuentan (la hoja ya
 * tapa la barra). Se decide mirando qué tiene el foco DESPUÉS de cada cambio:
 * si un campo enfocado desaparece (se cerró la hoja) el navegador no avisa que
 * lo dejaste, y la barra se quedaba escondida.
 */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isPageField = (el: Element | null) =>
      el instanceof HTMLElement &&
      !el.closest('[role="dialog"], [data-slot="drawer-content"]') &&
      (el.isContentEditable ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el instanceof HTMLInputElement && !["checkbox", "radio", "range", "color", "file", "button", "submit", "reset"].includes(el.type)));
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTyping(isPageField(document.activeElement)));
    };
    const events = ["focusin", "focusout", "pointerdown", "visibilitychange"] as const;
    for (const name of events) document.addEventListener(name, sync);
    // Una hoja que se cierra quita el campo del DOM sin `focusout`: se revisa al cambiar el DOM de las hojas.
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      for (const name of events) document.removeEventListener(name, sync);
      observer.disconnect();
    };
  }, []);
  return typing;
}

function TabIcon({ icon: Icon, current, dot }: { icon: LucideIcon; current: boolean; dot?: boolean }) {
  return (
    <span className={cn("relative grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50", current ? "bg-primary/45 dark:bg-primary/15" : "group-active:bg-fill-strong")}>
      <Icon className={cn("size-[1.35rem]", current ? "text-foreground dark:text-primary" : "text-muted-foreground")} strokeWidth={current ? 2.25 : 1.75} aria-hidden="true" />
      {dot && <span aria-hidden="true" className="absolute top-1 right-3 size-2 rounded-full bg-chart-3 ring-2 ring-card" />}
    </span>
  );
}

const TAB = "group flex min-w-0 flex-col items-center justify-center gap-1 pt-1.5 outline-none";
const TAB_LABEL = "max-w-full truncate px-0.5 text-[0.6875rem] leading-none tracking-tight";

/**
 * Navegación del teléfono, como una app nativa: barra fija abajo con dos
 * pestañas a cada lado de un botón redondo que flota en un hueco curvo de la
 * barra (la acción principal). La última pestaña, "Más", abre una hoja con el
 * resto de las secciones. Pestaña activa al estilo Material 3: píldora detrás
 * del ícono. Solo en pantallas chicas (en escritorio está el menú lateral).
 */
export function BottomNav({ sections, tabs, action, pathname }: BottomNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const typing = useTyping();
  const items = sections.flatMap((section) => section.items);
  const tabItems = tabs.map((href) => items.find((item) => item.href === href)).filter((item): item is NavItem => item !== undefined);
  const rest = sections.map((section) => ({ ...section, items: section.items.filter((item) => !tabs.includes(item.href)) })).filter((section) => section.items.length > 0);
  const active = activeHref(sections, pathname);
  const moreActive = active !== null && !tabs.includes(active);
  const moreBadge = rest.some((section) => section.items.some((item) => item.badge));
  const ActionIcon = action.icon;

  const tab = (item: NavItem) => {
    const current = item.href === active;
    return (
      <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined} className={TAB}>
        <TabIcon icon={item.icon} current={current} dot={Boolean(item.badge)} />
        <span className={cn(TAB_LABEL, current ? "font-semibold text-foreground" : "font-medium text-muted-foreground")}>{item.shortLabel ?? item.label}</span>
      </Link>
    );
  };

  return (
    <>
      <div
        className={cn(
          "no-print fixed inset-x-0 bottom-0 z-40 transition-transform duration-200 ease-out lg:hidden",
          typing && "pointer-events-none translate-y-[calc(100%+2.5rem)]",
        )}
      >
        <div aria-hidden="true" className="elevation-bar absolute inset-0">
          <div className="bottom-bar-shape h-full bg-card" />
        </div>
        <nav aria-label="Secciones" className="relative grid h-16 grid-cols-5">
          {tabItems.slice(0, 2).map(tab)}
          <button type="button" onClick={action.onClick} aria-label={action.ariaLabel} className="group relative flex flex-col items-center justify-end pb-2 outline-none">
            <span className="absolute top-0 left-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary text-primary-foreground shadow-float transition-transform duration-150 group-active:scale-90 group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50">
              <ActionIcon className="size-7" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className={cn(TAB_LABEL, "font-semibold text-foreground")}>{action.label}</span>
          </button>
          {tabItems.slice(2).map(tab)}
          <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-expanded={moreOpen} className={TAB}>
            <TabIcon icon={Ellipsis} current={moreActive} dot={moreBadge} />
            <span className={cn(TAB_LABEL, moreActive ? "font-semibold text-foreground" : "font-medium text-muted-foreground")}>Más</span>
          </button>
        </nav>
        <div className="h-[env(safe-area-inset-bottom)]" />
      </div>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen}>
        <DrawerContent className="pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <DrawerTitle className="px-5 pt-4 pb-1">Más</DrawerTitle>
          <DrawerDescription className="sr-only">El resto de las secciones de la app</DrawerDescription>
          <nav aria-label="Más secciones" className="overflow-y-auto px-3">
            {rest.map((section) => (
              <div key={section.id} className="pt-3">
                <p className="px-2 pb-1 text-[0.6875rem] font-semibold tracking-[0.04em] text-muted-foreground uppercase">{section.label}</p>
                <ul>
                  {section.items.map(({ href, label, icon: Icon, badge }) => {
                    const current = href === active;
                    return (
                      <li key={href}>
                        <Link
                          href={href}
                          onClick={() => setMoreOpen(false)}
                          aria-current={current ? "page" : undefined}
                          className={cn(
                            "flex h-14 items-center gap-3 rounded-xl px-2 text-[0.95rem] outline-none transition-colors active:bg-fill-strong focus-visible:ring-[3px] focus-visible:ring-ring/50",
                            current && "bg-fill-selected font-semibold",
                          )}
                        >
                          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", current ? "bg-primary/45 dark:bg-primary/15" : "bg-fill")}>
                            <Icon className={cn("size-5", current ? "text-foreground dark:text-primary" : "text-muted-foreground")} strokeWidth={1.75} aria-hidden="true" />
                          </span>
                          <span className="flex-1 truncate">{label}</span>
                          {badge ? (
                            <span className="flex min-w-6 items-center justify-center gap-1 rounded-full bg-fill px-2 py-0.5 text-xs font-semibold tabular-nums" aria-label={`${badge} pendientes`}>
                              <span aria-hidden="true" className="size-1.5 rounded-full bg-chart-3" />
                              {badge}
                            </span>
                          ) : null}
                          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </DrawerContent>
      </Drawer>
    </>
  );
}
