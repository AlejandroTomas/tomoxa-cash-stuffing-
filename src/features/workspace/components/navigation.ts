import { ArrowLeftRight, CalendarClock, ChartColumn, LayoutDashboard, Settings, Shapes, Wallet } from "lucide-react";
import type { NavSection } from "@/components/shell/types";

/** Pendientes que se muestran junto a cada entrada. */
export interface NavBadges {
  money: number;
  categories: number;
  scheduled: number;
}

/** El menú de la app. Las pestañas de una página nunca son entradas del menú. */
export function navigation(badges: NavBadges): NavSection[] {
  return [
    {
      id: "general",
      label: "General",
      items: [
        { href: "/", label: "Mi semana", shortLabel: "Semana", icon: LayoutDashboard },
        { href: "/movimientos", label: "Movimientos", shortLabel: "Historial", icon: ArrowLeftRight },
      ],
    },
    {
      id: "money",
      label: "Dinero",
      items: [
        { href: "/dinero", label: "Efectivo, débito y tarjetas", shortLabel: "Dinero", icon: Wallet, badge: badges.money },
        { href: "/categorias", label: "Categorías y topes", shortLabel: "Categorías", icon: Shapes, badge: badges.categories },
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

/** Las pestañas de la barra inferior del teléfono (el resto va en "Más"). */
export const MOBILE_TABS = ["/", "/movimientos", "/dinero"] as const;
