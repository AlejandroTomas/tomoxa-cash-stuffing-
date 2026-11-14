import { createBackup } from "../domain/backup";
import type { AccountInput } from "../domain/accounts";
import { normalizeSettings, type StartMode } from "../domain/seed";
import type { Envelope, LedgerSettings } from "../domain/types";
import type { MovementDraft } from "../domain/validation";
import { ledgerApiRepository as api } from "../repositories/ledger.api";
import { localLedgerRepository } from "../repositories/ledger.repository";
import type { LedgerData } from "../repositories/ledger.repository";

/** Lo que llega del servidor, con los ajustes completos (versiones viejas no traen todo). */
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
  saveEnvelope: (envelope: Envelope) => api.saveEnvelope(envelope),
  archiveEnvelope: (envelopeId: string) => api.archiveEnvelope(envelopeId),
  saveAccount: (input: AccountInput) => api.saveAccount(input),
  archiveAccount: (accountId: string) => api.archiveAccount(accountId),
  saveSettings: (settings: LedgerSettings) => api.saveSettings(settings),
  confirmSchedule: (scheduleId: string, payment: { date: string; amountMinor: number }) => api.confirmSchedule(scheduleId, payment),
  skipSchedule: (scheduleId: string) => api.skipSchedule(scheduleId),

  /**
   * ¿Quedó un libro de la versión sin servidor en este navegador? Devuelve su
   * resumen para ofrecer subirlo (o `null`). Nunca falla: si no se puede leer,
   * simplemente no se ofrece.
   */
  async localSummary(): Promise<{ movements: number; envelopes: number } | null> {
    try {
      if (!(await localLedgerRepository.isStarted())) return null;
      const data = await localLedgerRepository.loadAll();
      return { movements: data.movements.length, envelopes: data.envelopes.filter((envelope) => !envelope.archived).length };
    } catch {
      return null;
    }
  },

  /** Sube el libro de este navegador al servidor (reemplaza el compartido). */
  async uploadLocal(at: string): Promise<LedgerData> {
    const data = await localLedgerRepository.loadAll();
    const backup = createBackup({ accounts: data.accounts, envelopes: data.envelopes, movements: data.movements, settings: normalizeSettings(data.settings) }, at);
    return complete(await api.importBackup(JSON.stringify(backup)));
  },
};
