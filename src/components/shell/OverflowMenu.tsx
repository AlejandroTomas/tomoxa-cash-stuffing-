"use client";

import type { LucideIcon } from "lucide-react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface OverflowAction {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  /** Destructiva: va al final, en rojo y separada por un divisor. */
  destructive?: boolean;
  disabled?: boolean;
}

/** Menú "⋯": el resto de las acciones de una vista o de un renglón. */
export function OverflowMenu({ actions, label = "Más acciones", className }: { actions: readonly OverflowAction[]; label?: string; className?: string }) {
  const normal = actions.filter((action) => !action.destructive);
  const destructive = actions.filter((action) => action.destructive);
  const item = ({ label: text, icon: Icon, onSelect, destructive: danger, disabled }: OverflowAction) => (
    <DropdownMenuItem key={text} onSelect={onSelect} disabled={disabled} className={cn(danger && "text-destructive focus:text-destructive")}>
      {Icon && <Icon className={cn("size-4", danger && "text-destructive")} />}
      {text}
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} className={cn("rounded-lg", className)}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48 rounded-xl shadow-float">
        {normal.map(item)}
        {normal.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
        {destructive.map(item)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
