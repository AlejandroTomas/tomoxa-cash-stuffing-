"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { BrandRibbon } from "@/components/brand/BrandRibbon";
import { Button } from "@/components/ui/button";
import { useIsClient } from "@/hooks/useIsClient";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CommandPalette } from "./CommandPalette";
import { Sidebar } from "./Sidebar";
import type { NavSection, PaletteItem } from "./types";

interface AppShellProps {
  sections: readonly NavSection[];
  palette: readonly PaletteItem[];
  brand: ReactNode;
  /** Pie del menú lateral (usuario). */
  sidebarFooter?: ReactNode;
  /** Lado derecho de la barra superior (avisos, tema, usuario). */
  topbarEnd?: ReactNode;
  /** Botón flotante en celular (la acción principal). */
  fab?: ReactNode;
  children: ReactNode;
}

/**
 * La ventana de la app: menú lateral a toda la altura (escritorio), barra
 * superior de 52 px sobre el contenido y el área de contenido, que es la única
 * que se desplaza. En celular el menú es una hoja que abre la hamburguesa.
 * ⌘K / Ctrl K abre la paleta desde cualquier pantalla.
 */
export function AppShell({ sections, palette, brand, sidebarFooter, topbarEnd, fab, children }: AppShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  // Se decide ya montado para que el HTML del servidor y el del cliente coincidan.
  const isClient = useIsClient();
  const shortcut = isClient && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative isolate flex h-dvh overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
      {/* El arcoíris cruza toda la ventana, detrás de todo; menú y barra son vidrio para que se vea. */}
      <BrandRibbon scrollRef={mainRef} />
      <aside className="no-print hidden w-[248px] shrink-0 border-r border-divider bg-sidebar/80 backdrop-blur-xl backdrop-saturate-150 lg:block">
        <Sidebar sections={sections} pathname={pathname} brand={brand} footer={sidebarFooter} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-[52px] shrink-0 items-center gap-2 border-b border-divider bg-card/90 px-3 lg:bg-card/70 lg:px-6 lg:backdrop-blur-xl lg:backdrop-saturate-150">
          <Button variant="ghost" size="icon" className="rounded-lg lg:hidden" aria-label="Abrir menú" onClick={() => setMenuOpen(true)}>
            <Menu className="size-5" />
          </Button>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Buscar o ejecutar una acción"
            className="hidden h-8 w-72 items-center gap-2 rounded-lg bg-fill px-2.5 text-sm text-muted-foreground outline-none transition-colors hover:bg-fill-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 md:flex"
          >
            <Search className="size-3.5" aria-hidden="true" />
            <span className="flex-1 text-left">Buscar o ejecutar…</span>
            <kbd className="font-sans text-xs">{shortcut}</kbd>
          </button>
          <Button variant="ghost" size="icon" className="rounded-lg md:hidden" aria-label="Buscar o ejecutar una acción" onClick={() => setPaletteOpen(true)}>
            <Search className="size-5" />
          </Button>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">{topbarEnd}</div>
        </header>

        <main ref={mainRef} id="contenido" className="relative flex-1 overflow-x-hidden overflow-y-auto overscroll-contain print:overflow-visible">
          {children}
        </main>
      </div>

      {fab && <div className="no-print fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 lg:hidden">{fab}</div>}

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[280px] gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">Menú</SheetTitle>
          <SheetDescription className="sr-only">Secciones de la app</SheetDescription>
          <Sidebar sections={sections} pathname={pathname} brand={brand} footer={sidebarFooter} onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={palette} />
    </div>
  );
}
