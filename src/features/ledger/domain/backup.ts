import { z } from "zod";
import { checkCategory, checkStash } from "./categories";
import { checkSettings } from "./cards";
import { checkAccount } from "./accounts";
import { LEGACY_BACKUP_APP, legacyBackupSchema, migrateLegacy } from "./legacy";
import { accountSchema, categorySchema, movementSchema, settingsSchema, stashSchema } from "./schemas";
import type { Account, Category, LedgerSettings, Movement, Stash } from "./types";
import { checkMovement } from "./validation";

/** Identificador del formato. Los respaldos de la versión de sobres (`aurora-ledger` v1) también se leen. */
export const BACKUP_APP = "ahorroxa";
export const BACKUP_VERSION = 2;

/** Todo el libro. */
export interface BackupContents {
  accounts: Account[];
  categories: Category[];
  stashes: Stash[];
  movements: Movement[];
  settings: LedgerSettings;
}

/** Archivo de respaldo: todo el libro en JSON. */
export interface LedgerBackup extends BackupContents {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
}

const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  accounts: z.array(accountSchema).min(1),
  categories: z.array(categorySchema),
  stashes: z.array(stashSchema),
  movements: z.array(movementSchema),
  settings: settingsSchema,
});

export function createBackup(contents: BackupContents, exportedAt: string): LedgerBackup {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt, ...contents };
}

/** Nombre del archivo: "ahorroxa-respaldo-2026-10-16.json". */
export const backupFileName = (date: string) => `ahorroxa-respaldo-${date}.json`;

const duplicated = (items: readonly { id: string }[]) => items.length !== new Set(items.map((item) => item.id)).size;

/**
 * Revisa un libro completo: estructura, cuentas, categorías, apartados, ajustes
 * y cada movimiento en orden con las reglas. `null` si todo cuadra.
 */
export function checkContents(contents: BackupContents): string | null {
  const { accounts, categories, stashes, movements, settings } = contents;
  if (duplicated(accounts) || duplicated(categories) || duplicated(stashes) || duplicated(movements)) return "El respaldo tiene registros repetidos.";
  // Las reglas se aplican con todo activo (como cuando se registró).
  const active = {
    accounts: accounts.map((account) => ({ ...account, archived: false })),
    categories: categories.map((category) => ({ ...category, archived: false })),
    stashes: stashes.map((stash) => ({ ...stash, archived: false })),
  };
  for (const account of accounts) {
    const issue = checkAccount({ id: account.id, name: account.name, kind: account.kind, ...account.card }, active.accounts);
    if (issue && issue.code !== "NAME_TAKEN") return `La cuenta ${account.name} no es válida: ${issue.message}`;
  }
  for (const category of categories) {
    const issue = checkCategory(category, []);
    if (issue) return `La categoría ${category.name} no es válida: ${issue.message}`;
  }
  for (const stash of stashes) {
    const issue = checkStash(stash, []);
    if (issue) return `El apartado ${stash.name} no es válido: ${issue.message}`;
  }
  if (checkSettings(settings, active.accounts, active.categories)) return "Los ajustes del respaldo no son válidos.";
  const applied: Movement[] = [];
  for (const movement of movements) {
    const { id: _id, createdAt: _createdAt, createdBy: _createdBy, ...draft } = movement;
    const issue = checkMovement(draft, { ...active, movements: applied });
    if (issue) return `El movimiento "${movement.concept}" del ${movement.date} no cuadra: ${issue.message}`;
    applied.push(movement);
  }
  return null;
}

/**
 * Lee y valida un respaldo (de esta versión o de la de sobres, que se migra).
 * Si algún movimiento no pasa las reglas, el archivo se rechaza completo:
 * nunca se importa a medias.
 */
export function parseBackup(text: string, at: string): { contents: BackupContents } | { message: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { message: "Ese archivo no es un respaldo de Ahorroxa." };
  }
  const app = typeof raw === "object" && raw !== null && "app" in raw ? (raw as { app: unknown }).app : null;
  let contents: BackupContents;
  if (app === LEGACY_BACKUP_APP) {
    const legacy = legacyBackupSchema.safeParse(raw);
    if (!legacy.success) return { message: "El respaldo está dañado o es de una versión que no se reconoce." };
    const ordered = [...legacy.data.movements].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    contents = migrateLegacy({ ...legacy.data, movements: ordered }, at);
  } else {
    const parsed = backupSchema.safeParse(raw);
    if (!parsed.success) return { message: app === BACKUP_APP ? "El respaldo está dañado o es de una versión que no se reconoce." : "Ese archivo no es un respaldo de Ahorroxa." };
    const { accounts, categories, stashes, movements, settings } = parsed.data;
    contents = { accounts, categories, stashes, movements: [...movements].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), settings };
  }
  const problem = checkContents(contents);
  return problem ? { message: problem } : { contents };
}

