"use client";

import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import type { PaletteItem } from "./types";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly PaletteItem[];
}

const GROUPS: PaletteItem["group"][] = ["Acciones", "Ir a"];

/**
 * Paleta ⌘K / Ctrl K: ir a cualquier sección y ejecutar las acciones rápidas
 * (registrar, mover dinero, importar…). Es el único lugar de los accesos directos.
 * ↑↓ para moverse, Enter para abrir, Esc para cerrar.
 */
export function CommandPalette({ open, onOpenChange, items }: CommandPaletteProps) {
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Buscar o ejecutar"
      description="Ve a una sección o ejecuta una acción."
      showCloseButton={false}
      className="top-[18%] translate-y-0 rounded-2xl shadow-float sm:max-w-[560px]"
    >
      <CommandInput placeholder="Buscar o ejecutar una acción…" />
      <CommandList className="max-h-[min(420px,60dvh)]">
        <CommandEmpty>Nada coincide.</CommandEmpty>
        {GROUPS.map((group) => (
          <CommandGroup key={group} heading={group === "Acciones" ? "ACCIONES RÁPIDAS" : "IR A"}>
            {items
              .filter((item) => item.group === group)
              .map(({ id, label, description, icon: Icon, keywords, run }) => (
                <CommandItem
                  key={id}
                  value={`${label} ${keywords ?? ""}`}
                  onSelect={() => {
                    onOpenChange(false);
                    run();
                  }}
                  className="group gap-3 rounded-lg"
                >
                  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-fill text-foreground group-data-[selected=true]:bg-primary group-data-[selected=true]:text-primary-foreground [&_svg]:size-4.5!">
                    <Icon strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{label}</span>
                    {description && <span className="block truncate text-xs text-muted-foreground">{description}</span>}
                  </span>
                </CommandItem>
              ))}
          </CommandGroup>
        ))}
      </CommandList>
      <p className="hidden border-t border-divider bg-background px-4 py-2 text-xs text-muted-foreground sm:block">↑↓ Navegar · ↵ Abrir · esc Cerrar</p>
    </CommandDialog>
  );
}
