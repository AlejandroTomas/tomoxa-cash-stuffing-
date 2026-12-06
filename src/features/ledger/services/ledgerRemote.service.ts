import { NotFoundError } from "@/core/errors";
import type { ReconcileInput } from "../domain/reconcile";
import type { AccountInput } from "../domain/accounts";
import { LEGACY_BACKUP_APP } from "../domain/legacy";
import { normalizeSettings, type StartMode } from "../domain/seed";
import type { Category, LedgerSettings, Stash } from "../domain/types";
import type { MovementDraft } from "../domain/validation";
import { ledgerApiRepository as api } from "../repositories/ledger.api";
import { readLocalLegacyLedger } from "../repositories/legacyLocal";
import type { LedgerData } from "../repositories/ledger.repository";

/** Lo que llega del servidor, con los ajustes completos. */
const complete = (data: LedgerData): LedgerData => ({ ...data, settings: normalizeSettings(data.settings) });

/**
 * services/ del cliente: el libro compartido vive en el servidor (que valida
 * con las mismas reglas de `ledger.service.ts`). Aquí solo se orquesta.
 */
export const ledgerRemoteService = {
  async open(): Promise<LedgerData | null> {
    const data = await api.open();
    return data && complete(data);
  },
  start: async (mode: StartMode) => complete(await api.start(mode)),
  exportBackup: () => api.exportBackup(),
  importBackup: async (text: string) => complete(await api.importBackup(text)),
  record: (draft: MovementDraft) => api.record(draft),
  recordSplit: (parts: MovementDraft[]) => api.recordSplit(parts),
  recordMany: (drafts: MovementDraft[]) => api.recordMany(drafts),
  cancel: (movementId: string, date: string) => api.cancel(movementId, date),
  saveCategory: (category: Category) => api.saveCategory(category),
  setCategoryArchived: (categoryId: string, archived: boolean) => api.setCategoryArchived(categoryId, archived),
  saveStash: (stash: Stash) => api.saveStash(stash),
  archiveStash: (stashId: string) => api.archiveStash(stashId),
  saveAccount: (input: AccountInput) => api.saveAccount(input),
  archiveAccount: (accountId: string) => api.archiveAccount(accountId),
  saveSettings: (settings: LedgerSettings) => api.saveSettings(settings),
  confirmSchedule: (scheduleId: string, payment: { date: string; amountMinor: number }) => api.confirmSchedule(scheduleId, payment),
  skipSchedule: (scheduleId: string) => api.skipSchedule(scheduleId),
  reconcile: (input: ReconcileInput) => api.reconcile(input),

  /**
   * ¿Quedó un libro de la primera versión (sin servidor) en este navegador?
   * Devuelve su resumen para ofrecer subirlo (o `null`). Nunca falla.
   */
  async localSummary(): Promise<{ movements: number; envelopes: number } | null> {
    try {
      const legacy = await readLocalLegacyLedger();
      return legacy && { movements: legacy.movements.length, envelopes: legacy.envelopes.filter((envelope) => !envelope.archived).length };
    } catch {
      return null;
    }
  },

  /** Sube el libro de este navegador al servidor (reemplaza el compartido; el servidor lo migra). */
  async uploadLocal(at: string): Promise<LedgerData> {
    const legacy = await readLocalLegacyLedger();
    if (!legacy) throw new NotFoundError("No hay un libro guardado en este navegador.");
    const backup = { app: LEGACY_BACKUP_APP, version: 1, exportedAt: at, ...legacy, settings: legacy.settings ?? { recurringIncome: [], scheduled: [], weekStartsOn: 0, currency: "MXN" } };
    return complete(await api.importBackup(JSON.stringify(backup)));
  },
};
