import { createAsyncThunkWithErrorHandling } from "@/store/utils/createAsyncThunkWithErrorHandling";
import type { AccountInput } from "../domain/accounts";
import type { LedgerBackup } from "../domain/backup";
import type { ReconcileInput } from "../domain/reconcile";
import type { StartMode } from "../domain/seed";
import type { Account, Category, LedgerSettings, Movement, Stash } from "../domain/types";
import type { MovementDraft } from "../domain/validation";
import type { LedgerData } from "../repositories/ledger.repository";
import { ledgerRemoteService as service } from "../services/ledgerRemote.service";

/**
 * actions/: thunks delgados, uno por método del servicio. Privados: otros
 * módulos los importan desde `ledgerSlice`, que los reexporta.
 */
/** `null` = el libro compartido nunca se empezó (la interfaz pregunta cómo empezar). */
export const loadLedger = createAsyncThunkWithErrorHandling<LedgerData | null>("ledger/load", () => service.open());

/** Vuelve a leer el libro en segundo plano (cambios desde otro dispositivo). Sin avisos si falla. */
export const refreshLedger = createAsyncThunkWithErrorHandling<LedgerData | null>("ledger/refresh", () => service.open(), { silent: true });

export const exportLedger = createAsyncThunkWithErrorHandling<LedgerBackup>("ledger/export", () => service.exportBackup());

export const importLedger = createAsyncThunkWithErrorHandling<LedgerData, string>("ledger/import", (text) => service.importBackup(text));

/** ¿Quedó un libro de la primera versión en este navegador? (resumen o `null`). */
export const findLocalLedger = createAsyncThunkWithErrorHandling<{ movements: number; envelopes: number } | null>("ledger/findLocal", () => service.localSummary(), { silent: true });

/** Sube al servidor el libro que quedó en este navegador (se migra allá). */
export const uploadLocalLedger = createAsyncThunkWithErrorHandling<LedgerData, string>("ledger/uploadLocal", (at) => service.uploadLocal(at));

/** Empieza (o vuelve a empezar) de cero o con los datos de ejemplo. */
export const startLedger = createAsyncThunkWithErrorHandling<LedgerData, StartMode>("ledger/start", (mode) => service.start(mode));

export const recordMovement = createAsyncThunkWithErrorHandling<Movement, MovementDraft>("ledger/record", (draft) => service.record(draft));

/** Un gasto pagado con varias formas: todas las partes juntas. */
export const recordSplitExpense = createAsyncThunkWithErrorHandling<Movement[], MovementDraft[]>("ledger/recordSplit", (parts) => service.recordSplit(parts));

/** Renglones de un estado de cuenta: todos o ninguno. */
export const importStatement = createAsyncThunkWithErrorHandling<Movement[], MovementDraft[]>("ledger/importStatement", (drafts) => service.recordMany(drafts));

/** Devuelve las cancelaciones (varias si era un pago dividido). */
export const cancelMovement = createAsyncThunkWithErrorHandling<Movement[], { movementId: string; date: string }>("ledger/cancel", ({ movementId, date }) => service.cancel(movementId, date));

export const saveCategory = createAsyncThunkWithErrorHandling<Category, Category>("ledger/saveCategory", (category) => service.saveCategory(category));

export const setCategoryArchived = createAsyncThunkWithErrorHandling<Category, { categoryId: string; archived: boolean }>("ledger/setCategoryArchived", ({ categoryId, archived }) =>
  service.setCategoryArchived(categoryId, archived),
);

export const saveStash = createAsyncThunkWithErrorHandling<Stash, Stash>("ledger/saveStash", (stash) => service.saveStash(stash));

export const archiveStash = createAsyncThunkWithErrorHandling<Stash, string>("ledger/archiveStash", (stashId) => service.archiveStash(stashId));

export const saveAccount = createAsyncThunkWithErrorHandling<Account, AccountInput>("ledger/saveAccount", (input) => service.saveAccount(input));

export const archiveAccount = createAsyncThunkWithErrorHandling<Account, string>("ledger/archiveAccount", (accountId) => service.archiveAccount(accountId));

export const saveLedgerSettings = createAsyncThunkWithErrorHandling<LedgerSettings, LedgerSettings>("ledger/saveSettings", (settings) => service.saveSettings(settings));

/** Registra un pago programado (monto y fecha reales) y lo pasa a su siguiente fecha. */
export const confirmSchedule = createAsyncThunkWithErrorHandling<{ movement: Movement; settings: LedgerSettings }, { scheduleId: string; date: string; amountMinor: number }>(
  "ledger/confirmSchedule",
  ({ scheduleId, ...payment }) => service.confirmSchedule(scheduleId, payment),
);

/** Cuadrar con lo contado: libera apartados y ajusta cada cuenta (todo o nada). */
export const reconcileLedger = createAsyncThunkWithErrorHandling<{ movements: Movement[]; settings: LedgerSettings }, ReconcileInput>("ledger/reconcile", (input) => service.reconcile(input));

/** Omite esta vez un pago programado. */
export const skipSchedule = createAsyncThunkWithErrorHandling<LedgerSettings, string>("ledger/skipSchedule", (scheduleId) => service.skipSchedule(scheduleId));
