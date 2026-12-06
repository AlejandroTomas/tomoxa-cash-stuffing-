import { createSelector } from "@reduxjs/toolkit";

import { addDays, differenceInCalendarDays } from "date-fns";
import type { RootState } from "@/store";
import { parseLocalDate, toLocalIsoDate } from "@/utils/localDate";
import { sortAccounts } from "./domain/accounts";
import { ledgerAlerts } from "./domain/alerts";
import { accountPositions, computeBalances, moneyTotals, stashTotal } from "./domain/balances";
import { budgetRange, budgetStatuses, periodSummary, previousRange } from "./domain/budget";
import { cardSummaries } from "./domain/cards";
import { activeSorted } from "./domain/categories";
import { deferredByCard, installmentPlans } from "./domain/installments";
import { scheduleStatuses } from "./domain/schedules";
import { detectRecurring } from "./domain/subscriptions";
import type { BudgetPeriod } from "./domain/types";

/** Lectores del libro. Todo lo derivado (saldos) se calcula en `domain/`, memorizado. */
export const selectLedgerLoaded = (state: RootState) => state.ledger.loaded;
/** Primera vez: hay que elegir cómo empezar el libro. */
export const selectLedgerNeedsStart = (state: RootState) => state.ledger.needsStart;
export const selectAccounts = (state: RootState) => state.ledger.accounts;
export const selectCategories = (state: RootState) => state.ledger.categories;
export const selectStashes = (state: RootState) => state.ledger.stashes;
export const selectMovements = (state: RootState) => state.ledger.movements;
export const selectLedgerSettings = (state: RootState) => state.ledger.settings;

const today = (_state: RootState, day: string) => day;

/** Cuentas activas: efectivo, débito y tarjetas, en ese orden. */
export const selectActiveAccounts = createSelector(selectAccounts, (accounts) => sortAccounts(accounts.filter((account) => !account.archived)));
/** Categorías activas, en su orden. */
export const selectActiveCategories = createSelector(selectCategories, (categories) => activeSorted(categories));
/** Apartados activos, en su orden. */
export const selectActiveStashes = createSelector(selectStashes, (stashes) => activeSorted(stashes));

export const selectBalances = createSelector([selectAccounts, selectStashes, selectMovements], (accounts, stashes, movements) => computeBalances({ accounts, stashes, movements }));

/** Compras a meses vigentes con su avance. `today` = "YYYY-MM-DD". */
export const selectInstallmentPlans = createSelector([selectAccounts, selectMovements, selectBalances, today], (accounts, movements, balances, day) => installmentPlans(accounts, movements, balances.reversed, day));

/** Cada cuenta de efectivo y débito con su desglose: libre, apartado y para tarjetas. `today` = "YYYY-MM-DD". */
export const selectAccountPositions = createSelector([selectAccounts, selectBalances, selectInstallmentPlans], (accounts, balances, plans) => {
  const positions = accountPositions(accounts, balances, deferredByCard(plans));
  const order = new Map(sortAccounts(positions.map((position) => position.account)).map((account, index) => [account.id, index]));
  return [...positions].sort((a, b) => (order.get(a.account.id) ?? 0) - (order.get(b.account.id) ?? 0));
});

/** Todo el efectivo y todo el débito, con lo libre de cada uno. */
export const selectMoneyTotals = createSelector([selectAccountPositions, selectBalances], (positions, balances) => moneyTotals(positions, balances));

/** Tarjetas con deuda, lo reservado, próximo corte y estado de cuenta. `today` = "YYYY-MM-DD". */
export const selectCardSummaries = createSelector([selectAccounts, selectBalances, selectMovements, today], (accounts, balances, movements, day) => cardSummaries(accounts, balances, movements, day));

/** Apartados activos con su total y cuánto hay en cada cuenta. */
export const selectStashSummaries = createSelector([selectActiveStashes, selectBalances], (stashes, balances) =>
  stashes.map((stash) => ({ stash, totalMinor: stashTotal(balances, stash.id), byAccount: balances.stashes[stash.id] ?? {} })),
);

/** Cómo va el tope de cada categoría que lo tiene. `today` = "YYYY-MM-DD". */
export const selectBudgetStatuses = createSelector([selectCategories, selectMovements, selectBalances, selectAccounts, selectLedgerSettings, today], (categories, movements, balances, accounts, settings, day) =>
  budgetStatuses(categories, movements, balances.reversed, accounts, day, settings.weekStartsOn),
);

/** Lo gastado en el periodo que contiene `today` (y el anterior, para comparar). */
export const selectPeriodSummary = createSelector(
  [selectCategories, selectMovements, selectBalances, selectAccounts, selectLedgerSettings, today, (_state: RootState, _day: string, period: BudgetPeriod) => period],
  (categories, movements, balances, accounts, settings, day, period) => {
    const current = periodSummary(categories, movements, balances.reversed, accounts, budgetRange(day, period, settings.weekStartsOn), period);
    const before = previousRange(day, period, settings.weekStartsOn);
    const previous = periodSummary(categories, movements, balances.reversed, accounts, before, period);
    // El periodo anterior hasta el mismo día (para comparar "a estas alturas", no contra el periodo completo).
    const elapsed = differenceInCalendarDays(parseLocalDate(day), parseLocalDate(current.start));
    const sameDay = toLocalIsoDate(addDays(parseLocalDate(before.start), elapsed));
    const previousToDate = periodSummary(categories, movements, balances.reversed, accounts, { start: before.start, end: sameDay < before.end ? sameDay : before.end }, period);
    return { current, previous, previousToDate };
  },
);

/** Pagos programados con su estado (por confirmar, pronto, después). `today` = "YYYY-MM-DD". */
export const selectScheduleStatuses = createSelector([selectLedgerSettings, today], (settings, day) => scheduleStatuses(settings.scheduled, day));

/** Gastos que se repiten en el historial y aún no son pagos programados. `today` = "YYYY-MM-DD". */
export const selectRecurringSuggestions = createSelector([selectMovements, selectBalances, selectLedgerSettings, today], (movements, balances, settings, day) =>
  detectRecurring(movements, balances.reversed, settings.scheduled, day),
);

/** Todo lo pendiente (pagos de tarjeta, débito que no cubre, topes rebasados, programados). `today` = "YYYY-MM-DD". */
export const selectLedgerAlerts = createSelector(
  [(state: RootState, day: string) => selectCardSummaries(state, day), (state: RootState, day: string) => selectAccountPositions(state, day), (state: RootState, day: string) => selectBudgetStatuses(state, day), (state: RootState, day: string) => selectScheduleStatuses(state, day)],
  (cards, positions, budgets, schedules) => ledgerAlerts({ cards, positions, budgets, schedules }),
);
