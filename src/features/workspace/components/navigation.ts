import { ArrowLeftRight, CalendarClock, ChartColumn, FolderOpen, LayoutDashboard, Landmark, Settings } from "lucide-react";
import type { NavSection } from "@/components/shell/types";

/** Pendientes que se muestran junto a cada entrada. */
export interface NavBadges {
  accounts: number;
  scheduled: number;
}

/** El menú de la app. Las pestañas de una página nunca son entradas del menú. */
export function navigation(badges: NavBadges): NavSection[] {
  return [
    {
      id: "general",
      label: "General",
      items: [
        { href: "/", label: "Resumen", icon: LayoutDashboard },
        { href: "/sobres", label: "Sobres", icon: FolderOpen },
      ],
    },
    {
      id: "money",
      label: "Dinero",
      items: [
        { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
        { href: "/cuentas", label: "Cuentas y tarjetas", icon: Landmark, badge: badges.accounts },
        { href: "/programados", label: "Programados", icon: CalendarClock, badge: badges.scheduled },
      ],
    },
    {
      id: "analysis",
      label: "Análisis",
      items: [{ href: "/reportes", label: "Reportes", icon: ChartColumn }],
    },
    {
      id: "system",
      label: "Sistema",
      items: [{ href: "/ajustes", label: "Ajustes", icon: Settings }],
    },
  ];
}
