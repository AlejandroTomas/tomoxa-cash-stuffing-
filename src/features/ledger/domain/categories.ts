import { isValidBudget } from "./budget";
import { PALETTE } from "./palette";
import type { Category, CategoryIcon, LedgerSettings, Stash } from "./types";

/** Categorías (en qué se gasta) y apartados (dinero guardado): nombres, colores y reglas. */

export const CATEGORY_NAME_MAX = 20;
export const STASH_NAME_MAX = 24;
/** Meta de un apartado: hasta $100,000,000. */
export const STASH_GOAL_MAX_MINOR = 10_000_000_000;

export const CATEGORY_ICONS: readonly { icon: CategoryIcon; label: string }[] = [
  { icon: "tag", label: "General" },
  { icon: "cart", label: "Súper" },
  { icon: "food", label: "Comida" },
  { icon: "coffee", label: "Café" },
  { icon: "car", label: "Auto" },
  { icon: "fuel", label: "Gasolina" },
  { icon: "bus", label: "Transporte" },
  { icon: "home", label: "Casa" },
  { icon: "bill", label: "Servicios" },
  { icon: "health", label: "Salud" },
  { icon: "party", label: "Salidas" },
  { icon: "gift", label: "Regalos" },
  { icon: "shirt", label: "Ropa" },
  { icon: "kids", label: "Hijos" },
  { icon: "pet", label: "Mascota" },
  { icon: "school", label: "Escuela" },
  { icon: "phone", label: "Teléfono" },
  { icon: "travel", label: "Viajes" },
  { icon: "piggy", label: "Ahorro" },
  { icon: "wallet", label: "Cartera" },
];

const ICON_SET = new Set(CATEGORY_ICONS.map((option) => option.icon));

export interface CategoryIssue {
  code: "INVALID_NAME" | "NAME_TAKEN" | "INVALID_COLOR" | "INVALID_ICON" | "INVALID_BUDGET" | "INVALID_GOAL" | "NOT_EMPTY" | "IN_USE";
  field: "name" | "color" | "icon" | "budget" | "goalMinor" | "form";
  message: string;
}

const normalize = (name: string) => name.trim().toLocaleLowerCase("es");
const validColor = (hex: string) => /^#[0-9a-f]{6}$/i.test(hex);

/** Reglas para crear o editar una categoría. */
export function checkCategory(category: Category, categories: readonly Category[]): CategoryIssue | null {
  const name = category.name.trim();
  if (!name || name.length > CATEGORY_NAME_MAX) return { code: "INVALID_NAME", field: "name", message: `Ponle un nombre (máximo ${CATEGORY_NAME_MAX} caracteres).` };
  if (categories.some((other) => other.id !== category.id && !other.archived && normalize(other.name) === normalize(name))) {
    return { code: "NAME_TAKEN", field: "name", message: "Ya hay una categoría con ese nombre." };
  }
  if (!validColor(category.color)) return { code: "INVALID_COLOR", field: "color", message: "Elige un color." };
  if (!ICON_SET.has(category.icon)) return { code: "INVALID_ICON", field: "icon", message: "Elige un ícono." };
  if (category.budget && !isValidBudget(category.budget)) return { code: "INVALID_BUDGET", field: "budget", message: "Escribe un tope mayor que cero." };
  return null;
}

/** Archivar una categoría: siempre se puede, salvo que un pago programado la use. */
export function checkArchiveCategory(category: Category, settings: LedgerSettings): CategoryIssue | null {
  const schedule = settings.scheduled.find((candidate) => candidate.categoryId === category.id);
  if (schedule) return { code: "IN_USE", field: "form", message: `El pago programado "${schedule.label}" usa esta categoría: cámbialo en Programados primero.` };
  return null;
}

/** Reglas para crear o editar un apartado. */
export function checkStash(stash: Stash, stashes: readonly Stash[]): CategoryIssue | null {
  const name = stash.name.trim();
  if (!name || name.length > STASH_NAME_MAX) return { code: "INVALID_NAME", field: "name", message: `Ponle un nombre (máximo ${STASH_NAME_MAX} caracteres).` };
  if (stashes.some((other) => other.id !== stash.id && !other.archived && normalize(other.name) === normalize(name))) {
    return { code: "NAME_TAKEN", field: "name", message: "Ya hay un apartado con ese nombre." };
  }
  if (!validColor(stash.color)) return { code: "INVALID_COLOR", field: "color", message: "Elige un color." };
  if (stash.goalMinor !== undefined && (!Number.isInteger(stash.goalMinor) || stash.goalMinor <= 0 || stash.goalMinor > STASH_GOAL_MAX_MINOR)) {
    return { code: "INVALID_GOAL", field: "goalMinor", message: "Escribe una meta mayor que cero." };
  }
  return null;
}

/** Archivar un apartado: solo vacío en todas sus cuentas. */
export function checkArchiveStash(totalMinor: number): CategoryIssue | null {
  if (totalMinor !== 0) return { code: "NOT_EMPTY", field: "form", message: "Primero saca su dinero: solo se archivan apartados vacíos." };
  return null;
}

/** Activas y en su orden. */
export const activeSorted = <T extends { archived: boolean; order: number; name: string }>(items: readonly T[]): T[] =>
  items.filter((item) => !item.archived).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "es"));

/** Categorías con las que empieza un libro nuevo (sin topes: los pone el usuario). */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: "cat-despensa", name: "Despensa", color: PALETTE[3], icon: "cart", order: 0, archived: false },
  { id: "cat-comida", name: "Comida", color: PALETTE[5], icon: "food", order: 1, archived: false },
  { id: "cat-transporte", name: "Transporte", color: PALETTE[1], icon: "bus", order: 2, archived: false },
  { id: "cat-casa", name: "Casa y servicios", color: PALETTE[2], icon: "home", order: 3, archived: false },
  { id: "cat-salud", name: "Salud", color: PALETTE[6], icon: "health", order: 4, archived: false },
  { id: "cat-salidas", name: "Salidas", color: PALETTE[7], icon: "party", order: 5, archived: false },
  { id: "cat-otros", name: "Otros", color: PALETTE[8], icon: "tag", order: 6, archived: false },
];

/** Apartados con los que empieza un libro nuevo. */
export const DEFAULT_STASHES: Stash[] = [{ id: "stash-ahorro", name: "Ahorros", color: PALETTE[0], order: 0, archived: false }];
