import { createSlice, isFulfilled } from "@reduxjs/toolkit";

import {
  archiveAccount,
  archiveStash,
  cancelMovement,
  confirmSchedule,
  exportLedger,
  findLocalLedger,
  importLedger,
  importStatement,
  loadLedger,
  reconcileLedger,
  recordMovement,
  recordSplitExpense,
  refreshLedger,
  saveAccount,
  saveCategory,
  saveLedgerSettings,
  saveStash,
  setCategoryArchived,
  skipSchedule,
  startLedger,
  uploadLocalLedger,
} from "./actions/ledger.actions";
import { EMPTY_SETTINGS } from "./domain/seed";
import type { Account, Category, LedgerSettings, Movement, Stash } from "./domain/types";
import type { LedgerData } from "./repositories/ledger.repository";

/**
 * El libro en memoria (copia del libro compartido que vive en el servidor). Solo datos:
 * los saldos se derivan en `selector.ts`; carga y errores viven en loadingSlice.
 */
interface LedgerState {
  loaded: boolean;
  /** El libro compartido nunca se empezó: falta elegir cómo empezar. */
  needsStart: boolean;
  accounts: Account[];
  categories: Category[];
  stashes: Stash[];
  movements: Movement[];
  settings: LedgerSettings;
  /** Escrituras confirmadas en esta sesión: una recarga de fondo que empezó antes de una escritura no la pisa. */
  writes: number;
  refreshBase: number;
}

const initialState: LedgerState = { loaded: false, needsStart: false, accounts: [], categories: [], stashes: [], movements: [], settings: EMPTY_SETTINGS, writes: 0, refreshBase: 0 };

const upsert = <T extends { id: string }>(items: T[], value: T) => (items.some((item) => item.id === value.id) ? items.map((item) => (item.id === value.id ? value : item)) : [...items, value]);

function replace(state: LedgerState, payload: LedgerData) {
  state.loaded = true;
  state.needsStart = false;
  state.accounts = payload.accounts;
  state.categories = payload.categories;
  state.stashes = payload.stashes;
  state.movements = payload.movements;
  state.settings = payload.settings ?? EMPTY_SETTINGS;
}

const ledgerSlice = createSlice({
  name: "ledger",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadLedger.fulfilled, (state, { payload }) => {
        if (payload) replace(state, payload);
        else if (!state.loaded) state.needsStart = true;
      })
      .addCase(refreshLedger.pending, (state) => {
        state.refreshBase = state.writes;
      })
      .addCase(refreshLedger.fulfilled, (state, { payload }) => {
        // Si hubo una escritura mientras se leía, lo leído ya es viejo: se espera a la próxima.
        if (state.writes !== state.refreshBase) return;
        // Otro dispositivo pudo reiniciar el libro: si ya no existe, se vuelve a preguntar.
        if (payload) replace(state, payload);
        else if (state.loaded) Object.assign(state, { ...initialState, needsStart: true, writes: state.writes });
      })
      .addCase(importLedger.fulfilled, (state, { payload }) => replace(state, payload))
      .addCase(uploadLocalLedger.fulfilled, (state, { payload }) => replace(state, payload))
      .addCase(startLedger.fulfilled, (state, { payload }) => replace(state, payload))
      .addCase(recordMovement.fulfilled, (state, { payload }) => {
        state.movements.push(payload);
      })
      .addCase(recordSplitExpense.fulfilled, (state, { payload }) => {
        state.movements.push(...payload);
      })
      .addCase(cancelMovement.fulfilled, (state, { payload }) => {
        state.movements.push(...payload);
      })
      .addCase(importStatement.fulfilled, (state, { payload }) => {
        state.movements.push(...payload);
      })
      .addCase(confirmSchedule.fulfilled, (state, { payload }) => {
        state.movements.push(payload.movement);
        state.settings = payload.settings;
      })
      .addCase(reconcileLedger.fulfilled, (state, { payload }) => {
        state.movements.push(...payload.movements);
        state.settings = payload.settings;
      })
      .addCase(skipSchedule.fulfilled, (state, { payload }) => {
        state.settings = payload;
      })
      .addCase(saveCategory.fulfilled, (state, { payload }) => {
        state.categories = upsert(state.categories, payload);
      })
      .addCase(setCategoryArchived.fulfilled, (state, { payload }) => {
        state.categories = upsert(state.categories, payload);
      })
      .addCase(saveStash.fulfilled, (state, { payload }) => {
        state.stashes = upsert(state.stashes, payload);
      })
      .addCase(archiveStash.fulfilled, (state, { payload }) => {
        state.stashes = upsert(state.stashes, payload);
      })
      .addCase(saveLedgerSettings.fulfilled, (state, { payload }) => {
        state.settings = payload;
      })
      .addCase(saveAccount.fulfilled, (state, { payload }) => {
        state.accounts = upsert(state.accounts, payload);
      })
      .addCase(archiveAccount.fulfilled, (state, { payload }) => {
        state.accounts = upsert(state.accounts, payload);
      })
      .addMatcher(
        isFulfilled(
          recordMovement,
          recordSplitExpense,
          importStatement,
          cancelMovement,
          saveCategory,
          setCategoryArchived,
          saveStash,
          archiveStash,
          saveLedgerSettings,
          saveAccount,
          archiveAccount,
          confirmSchedule,
          skipSchedule,
          reconcileLedger,
          startLedger,
          importLedger,
          uploadLocalLedger,
        ),
        (state) => {
          state.writes += 1;
        },
      );
  },
});

export default ledgerSlice.reducer;

// Los thunks se reexportan desde el slice: es la API pública del feature.
export {
  archiveAccount,
  archiveStash,
  cancelMovement,
  confirmSchedule,
  exportLedger,
  findLocalLedger,
  importLedger,
  importStatement,
  loadLedger,
  reconcileLedger,
  recordMovement,
  recordSplitExpense,
  refreshLedger,
  saveAccount,
  saveCategory,
  saveLedgerSettings,
  saveStash,
  setCategoryArchived,
  skipSchedule,
  startLedger,
  uploadLocalLedger,
};
