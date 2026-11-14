import { http } from "@/core/http/client";
import type { LedgerBackup } from "../domain/backup";
import type { AccountInput } from "../domain/accounts";
import type { StartMode } from "../domain/seed";
import type { Account, Envelope, LedgerSettings, Movement } from "../domain/types";
import type { MovementDraft } from "../domain/validation";
import type { LedgerData } from "./ledger.repository";

const id = (value: string) => encodeURIComponent(value);

/**
 * El libro compartido a través de la API propia (`app/api/ledger/**`). Un
 * método por endpoint; las reglas se aplican en el servidor.
 */
export const ledgerApiRepository = {
  open: () => http.get<LedgerData | null>("/api/ledger"),
  start: (mode: StartMode) => http.post<LedgerData>("/api/ledger/start", { mode }),
  exportBackup: () => http.get<LedgerBackup>("/api/ledger/backup"),
  importBackup: (text: string) => http.post<LedgerData>("/api/ledger/backup", { text }),
  record: (draft: MovementDraft) => http.post<Movement>("/api/ledger/movements", { draft }),
  recordSplit: (parts: MovementDraft[]) => http.post<Movement[]>("/api/ledger/movements/split", { parts }),
  recordMany: (drafts: MovementDraft[]) => http.post<Movement[]>("/api/ledger/movements/batch", { drafts }),
  cancel: (movementId: string, date: string) => http.post<Movement[]>(`/api/ledger/movements/${id(movementId)}/cancel`, { date }),
  saveEnvelope: (envelope: Envelope) => http.put<Envelope>("/api/ledger/envelopes", { envelope }),
  archiveEnvelope: (envelopeId: string) => http.post<Envelope>(`/api/ledger/envelopes/${id(envelopeId)}/archive`),
  saveAccount: (input: AccountInput) => http.put<{ account: Account; envelope: Envelope | null }>("/api/ledger/accounts", { input }),
  archiveAccount: (accountId: string) => http.post<{ account: Account; envelope: Envelope | null }>(`/api/ledger/accounts/${id(accountId)}/archive`),
  saveSettings: (settings: LedgerSettings) => http.put<LedgerSettings>("/api/ledger/settings", { settings }),
  confirmSchedule: (scheduleId: string, payment: { date: string; amountMinor: number }) =>
    http.post<{ movement: Movement; settings: LedgerSettings }>(`/api/ledger/schedules/${id(scheduleId)}/confirm`, payment),
  skipSchedule: (scheduleId: string) => http.post<LedgerSettings>(`/api/ledger/schedules/${id(scheduleId)}/skip`),
};
