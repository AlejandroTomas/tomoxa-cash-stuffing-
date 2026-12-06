import { NotFoundError } from "@/core/errors";
import type { LegacyContents } from "../domain/legacy";
import type { Account, Category, LedgerSettings, Movement, Stash } from "../domain/types";

/** Todo el libro tal como está guardado. */
export interface LedgerData {
  accounts: Account[];
  categories: Category[];
  stashes: Stash[];
  movements: Movement[];
  settings: LedgerSettings | null;
}

export type LedgerContents = Omit<LedgerData, "settings"> & { settings: LedgerSettings };

/**
 * En qué estado está el libro guardado:
 * - `none`: nadie lo ha empezado.
 * - `legacy`: es un libro de sobres (versión 1) que hay que migrar.
 * - `current`: libro de cuentas y categorías.
 */
export type LedgerStatus = "none" | "legacy" | "current";

/**
 * Dónde se guarda el libro. Solo lectura y escritura: las reglas viven en el
 * servicio. Los movimientos solo se agregan (nunca se editan ni se borran);
 * corregir es agregar una cancelación. `replaceAll` es la única excepción:
 * empezar, importar un respaldo o migrar el libro de sobres.
 *
 * Implementaciones: MongoDB en el servidor (`ledger.mongo.ts`) y en memoria
 * (aquí abajo, para los tests del servicio).
 */
export interface LedgerRepository {
  status(): Promise<LedgerStatus>;
  loadAll(): Promise<LedgerData>;
  /** El libro de sobres tal como quedó guardado (solo con `status() === "legacy"`). */
  loadLegacy(): Promise<LegacyContents>;
  /** Reemplaza todo el libro. Si había un libro de sobres, lo guarda aparte antes (para volver atrás). */
  replaceAll(data: LedgerContents, at: string): Promise<void>;
  /** Uno o varios movimientos que van juntos: todos o ninguno. */
  addMovements(movements: readonly Movement[]): Promise<void>;
  putAccount(account: Account): Promise<void>;
  putCategory(category: Category): Promise<void>;
  putStash(stash: Stash): Promise<void>;
  saveSettings(settings: LedgerSettings): Promise<void>;
}

/** Un libro en memoria (tests). `legacy` simula un libro de sobres guardado. */
export function createMemoryLedgerRepository(legacy?: LegacyContents): LedgerRepository & { archivedLegacy: LegacyContents | null } {
  let state: LedgerData = { accounts: [], categories: [], stashes: [], movements: [], settings: null };
  let status: LedgerStatus = legacy ? "legacy" : "none";
  const clone = <T>(value: T): T => structuredClone(value);
  const upsert = <T extends { id: string }>(items: T[], value: T) => (items.some((item) => item.id === value.id) ? items.map((item) => (item.id === value.id ? value : item)) : [...items, value]);

  const repository = {
    archivedLegacy: null as LegacyContents | null,
    async status() {
      return status;
    },
    async loadAll() {
      return clone({ ...state, categories: [...state.categories].sort((a, b) => a.order - b.order), stashes: [...state.stashes].sort((a, b) => a.order - b.order) });
    },
    async loadLegacy() {
      if (!legacy) throw new NotFoundError("No hay libro de sobres.");
      return clone(legacy);
    },
    async replaceAll(data: LedgerContents) {
      if (status === "legacy" && legacy) repository.archivedLegacy = clone(legacy);
      state = clone(data);
      status = "current";
    },
    async addMovements(movements: readonly Movement[]) {
      const ids = new Set(state.movements.map((movement) => movement.id));
      if (movements.some((movement) => ids.has(movement.id))) throw new Error("Movimiento repetido.");
      state.movements = [...state.movements, ...clone(movements)];
    },
    async putAccount(account: Account) {
      state.accounts = upsert(state.accounts, clone(account));
    },
    async putCategory(category: Category) {
      state.categories = upsert(state.categories, clone(category));
    },
    async putStash(stash: Stash) {
      state.stashes = upsert(state.stashes, clone(stash));
    },
    async saveSettings(settings: LedgerSettings) {
      state.settings = clone(settings);
    },
  };
  return repository;
}
