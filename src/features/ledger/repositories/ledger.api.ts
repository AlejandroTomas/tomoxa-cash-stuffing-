import { http } from "@/core/http/client";
import type { LedgerBackup } from "../domain/backup";
import type { AccountInput } from "../domain/accounts";
import type { ReconcileInput } from "../domain/reconcile";
import type { StartMode } from "../domain/seed";
import type { Account, Category, LedgerSettings, Movement, Stash } from "../domain/types";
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
  saveCategory: (category: Category) => http.put<Category>("/api/ledger/categories", { category }),
  setCategoryArchived: (categoryId: string, archived: boolean) => http.post<Category>(`/api/ledger/categories/${id(categoryId)}/archive`, { archived }),
  saveStash: (stash: Stash) => http.put<Stash>("/api/ledger/stashes", { stash }),
  archiveStash: (stashId: string) => http.post<Stash>(`/api/ledger/stashes/${id(stashId)}/archive`),
  saveAccount: (input: AccountInput) => http.put<Account>("/api/ledger/accounts", { input }),
  archiveAccount: (accountId: string) => http.post<Account>(`/api/ledger/accounts/${id(accountId)}/archive`),
  saveSettings: (settings: LedgerSettings) => http.put<LedgerSettings>("/api/ledger/settings", { settings }),
  confirmSchedule: (scheduleId: string, payment: { date: string; amountMinor: number }) =>
    http.post<{ movement: Movement; settings: LedgerSettings }>(`/api/ledger/schedules/${id(scheduleId)}/confirm`, payment),
  skipSchedule: (scheduleId: string) => http.post<LedgerSettings>(`/api/ledger/schedules/${id(scheduleId)}/skip`),
  reconcile: (input: ReconcileInput) => http.post<{ movements: Movement[]; settings: LedgerSettings }>("/api/ledger/reconcile", input),
};
