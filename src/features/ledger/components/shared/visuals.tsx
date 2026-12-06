import {
  Baby,
  Banknote,
  Bus,
  Car,
  Coffee,
  CreditCard,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Landmark,
  PartyPopper,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Shirt,
  ShoppingCart,
  Smartphone,
  Tag,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { gradientFor, inkFor } from "../../domain/palette";
import type { AccountKind, CategoryIcon } from "../../domain/types";

/** Ícono de cada categoría. */
export const CATEGORY_ICON_COMPONENTS: Record<CategoryIcon, LucideIcon> = {
  tag: Tag,
  cart: ShoppingCart,
  car: Car,
  bus: Bus,
  fuel: Fuel,
  food: UtensilsCrossed,
  coffee: Coffee,
  home: House,
  bill: Receipt,
  health: HeartPulse,
  party: PartyPopper,
  gift: Gift,
  shirt: Shirt,
  kids: Baby,
  pet: PawPrint,
  school: GraduationCap,
  phone: Smartphone,
  travel: Plane,
  piggy: PiggyBank,
  wallet: Wallet,
};

/** Ícono de cada tipo de cuenta. */
export const ACCOUNT_ICONS: Record<AccountKind, LucideIcon> = { cash: Banknote, debit: Landmark, credit: CreditCard };

/** Cuadro de color con el ícono de una categoría (o de un apartado, con la alcancía). */
export function CategoryBadge({ color, icon, size = "md", className }: { color: string; icon: CategoryIcon; size?: "sm" | "md" | "lg"; className?: string }) {
  const Icon = CATEGORY_ICON_COMPONENTS[icon] ?? Tag;
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center", size === "sm" ? "size-7 rounded-md" : size === "lg" ? "size-11 rounded-xl" : "size-9 rounded-lg", className)}
      style={{ background: gradientFor(color), color: inkFor(color) }}
    >
      <Icon className={size === "sm" ? "size-3.5" : size === "lg" ? "size-5.5" : "size-4.5"} strokeWidth={2} />
    </span>
  );
}

/** Cuadro neutro con el ícono de un tipo de cuenta. */
export function AccountBadge({ kind, size = "md", className }: { kind: AccountKind; size?: "sm" | "md"; className?: string }) {
  const Icon = ACCOUNT_ICONS[kind];
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center bg-fill text-foreground", size === "sm" ? "size-7 rounded-md" : "size-9 rounded-lg", className)}>
      <Icon className={size === "sm" ? "size-3.5" : "size-4.5"} strokeWidth={1.75} />
    </span>
  );
}
