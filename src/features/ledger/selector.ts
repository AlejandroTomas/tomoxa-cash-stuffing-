import { createSelector } from "@reduxjs/toolkit";

import type { RootState } from "@/store";
import { computeBalances, moneyBreakdown, overdrawn, totalCash, unbackedDebt } from "./domain/balances";
import { UNASSIGNED_ENVELOPE_ID } from "./domain/envelopes";
import { budgetStatus, type BudgetStatus } from "./domain/budget";
import { envelopePeriodSummary, type EnvelopePeriodSummary } from "./domain/envelopePeriod";
import type { BudgetPeriod } from "./domain/types";
import { cardSummaries } from "./domain/cards";
import { deferredByCard, installmentPlans } from "./domain/installments";
import { scheduleStatuses } from "./domain/schedules";
import { ledgerAlerts } from "./domain/alerts";
import { detectRecurring } from "./domain/subscriptions";

/** Lectores del libro. Todo lo derivado (saldos) se calcula en `domain/`, memorizado. */
export const selectLedgerLoaded = (state: RootState) => state.ledger.loaded;
/** Primera vez: hay que elegir cómo empezar el libro. */
export const selectLedgerNeedsStart = (state: RootState) => state.ledger.needsStart;
export const selectAccounts = (state: RootState) => state.ledger.accounts;
export const selectEnvelopes = (state: RootState) => state.ledger.envelopes;
export const selectMovements = (state: RootState) => state.ledger.movements;
export const selectLedgerSettings = (state: RootState) => state.ledger.settings;

/** Sobres visibles en la carpeta (no archivados), en su orden. */
export const selectActiveEnvelopes = createSelector(selectEnvelopes, (envelopes) =>
  [...envelopes].filter((envelope) => !envelope.archived).sort((a, b) => a.order - b.order),
);

export const selectBalances = createSelector([selectAccounts, selectEnvelopes, selectMovements], (accounts, envelopes, movements) =>
  computeBalances({ accounts, envelopes, movements }),
);

/** Desglose de Disponible: tu dinero (por cuenta) = apartado en sobres + sin repartir. */
export const selectMoneyBreakdown = createSelector([selectAccounts, selectBalances], (accounts, balances) => moneyBreakdown(accounts, balances, UNASSIGNED_ENVELOPE_ID));

/** Compras a meses vigentes con su avance. `today` = "YYYY-MM-DD". */
export const selectInstallmentPlans = createSelector(
  [selectAccounts, selectMovements, selectBalances, (_state: RootState, today: string) => today],
  (accounts, movements, balances, today) => installmentPlans(accounts, movements, balances.reversed, today),
);

/** Resumen para avisos: dinero real, sobregirado y deuda sin respaldo (sin las mensualidades que aún no tocan). `today` = "YYYY-MM-DD". */
export const selectLedgerHealth = createSelector([selectBalances, selectAccounts, selectInstallmentPlans], (balances, accounts, plans) => ({
  cash: totalCash(balances),
  overdrawn: overdrawn(balances),
  unbackedDebt: unbackedDebt(balances, accounts, deferredByCard(plans)),
}));

/** Tarjetas con deuda, reserva, deuda sin respaldo, próximo corte y estado de cuenta. `today` = "YYYY-MM-DD". */
export const selectCardSummaries = createSelector(
  [selectAccounts, selectBalances, selectMovements, (_state: RootState, today: string) => today],
  (accounts, balances, movements, today) => cardSummaries(accounts, balances, movements, today),
);

/** Presupuesto de cada sobre activo que lo tiene (id → estado del periodo actual). `today` = "YYYY-MM-DD". */
export const selectBudgets = createSelector(
  [selectActiveEnvelopes, selectBalances, selectMovements, selectLedgerSettings, (_state: RootState, today: string) => today],
  (envelopes, balances, movements, settings, today) => {
    const budgets: Record<string, BudgetStatus> = {};
    for (const envelope of envelopes) {
      const status = budgetStatus(envelope, balances.envelopes[envelope.id] ?? 0, movements, balances.reversed, today, settings.weekStartsOn);
      if (status) budgets[envelope.id] = status;
    }
    return budgets;
  },
);

/** La cuenta del periodo (semana, quincena o mes que contiene `today`) de cada sobre activo. */
export const selectEnvelopePeriods = createSelector(
  [
    selectActiveEnvelopes,
    selectMovements,
    selectAccounts,
    selectBalances,
    selectLedgerSettings,
    (_state: RootState, today: string) => today,
    (_state: RootState, _today: string, period: BudgetPeriod) => period,
  ],
  (envelopes, movements, accounts, balances, settings, today, period) => {
    const context = { movements, accounts, reversed: balances.reversed, today, weekStartsOn: settings.weekStartsOn };
    const summaries: Record<string, EnvelopePeriodSummary> = {};
    for (const envelope of envelopes) summaries[envelope.id] = envelopePeriodSummary(envelope.id, period, context);
    return summaries;
  },
);

/** Pagos programados con su estado (por confirmar, pronto, después), del más próximo al más lejano. `today` = "YYYY-MM-DD". */
export const selectScheduleStatuses = createSelector([selectLedgerSettings, (_state: RootState, today: string) => today], (settings, today) => scheduleStatuses(settings.scheduled, today));

/** Gastos que se repiten en el historial y aún no son pagos programados. `today` = "YYYY-MM-DD". */
export const selectRecurringSuggestions = createSelector(
  [selectMovements, selectBalances, selectLedgerSettings, (_state: RootState, today: string) => today],
  (movements, balances, settings, today) => detectRecurring(movements, balances.reversed, settings.scheduled, today),
);

/** Sobres activos sobregirados con su saldo. */
export const selectOverdrawnEnvelopes = createSelector([selectActiveEnvelopes, selectBalances], (envelopes, balances) =>
  envelopes.filter((envelope) => (balances.envelopes[envelope.id] ?? 0) < 0).map((envelope) => ({ envelope, balance: balances.envelopes[envelope.id] ?? 0 })),
);

/** Todo lo pendiente (pagos, sobregiros, mensualidades, programados). `today` = "YYYY-MM-DD". */
export const selectLedgerAlerts = createSelector(
  [(state: RootState, today: string) => selectCardSummaries(state, today), (state: RootState, today: string) => selectLedgerHealth(state, today), selectOverdrawnEnvelopes, (state: RootState, today: string) => selectScheduleStatuses(state, today)],
  (cards, health, overdrawnList, schedules) => ledgerAlerts({ cards, unbackedDebt: health.unbackedDebt, overdrawn: overdrawnList, schedules }),
);
