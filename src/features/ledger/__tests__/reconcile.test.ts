import { accountPositions, computeBalances, stashTotal } from "../domain/balances";
import { budgetRange, budgetStatuses, periodSummary } from "../domain/budget";
import type { LedgerData } from "../repositories/ledger.repository";
import { reconcileDrafts, reconcileLines } from "../domain/reconcile";
import { createMemoryLedgerRepository } from "../repositories/ledger.repository";
import { createLedgerService } from "../services/ledger.service";

function setup() {
  const repository = createMemoryLedgerRepository();
  let id = 0;
  const service = createLedgerService({ repository, now: () => new Date("2026-12-06T18:00:00.000Z"), newId: () => `new-${++id}`, actor: "alejandro" });
  return { repository, service };
}

describe("cuadrar con lo contado", () => {
  it("regresa lo apartado a libre y deja cada cuenta igual a lo contado, sin borrar nada", async () => {
    const { service } = setup();
    await service.start("sample");
    await service.record({ kind: "setAside", date: "2026-12-06", concept: "Ahorro", amountMinor: 300_00, accountId: "cash", stashId: "stash-ahorro" });
    const before = await service.load();
    const balances = computeBalances(before);
    const counts = { cash: balances.accounts.cash + 241_50, debit: balances.accounts.debit - 100_00, visa: balances.debt.visa + 50_00 };

    const lines = reconcileLines(before, counts);
    expect(lines.map((line) => [line.account.id, line.differenceMinor])).toEqual([
      ["cash", 241_50],
      ["debit", -100_00],
      ["visa", 50_00],
    ]);

    const { movements } = await service.reconcile({ date: "2026-12-06", counts, releaseStashes: true });
    expect(movements.map((movement) => [movement.kind, movement.accountId, movement.direction ?? null])).toEqual(
      expect.arrayContaining([
        ["release", "cash", null],
        ["adjustment", "cash", "up"],
        ["adjustment", "debit", "down"],
        ["adjustment", "visa", "up"],
      ]),
    );

    const after = await service.load();
    const now = computeBalances(after);
    expect(now.accounts.cash).toBe(counts.cash);
    expect(now.accounts.debit).toBe(counts.debit);
    expect(now.debt.visa).toBe(counts.visa);
    for (const stash of after.stashes) expect(stashTotal(now, stash.id)).toBe(0);
    // Nada se borra: el historial completo sigue ahí.
    expect(after.movements.slice(0, before.movements.length)).toEqual(before.movements);
    // Cada cuenta sigue cuadrando: libre + apartado + para tarjetas = saldo.
    for (const position of accountPositions(after.accounts, now, {})) expect(position.freeMinor + position.stashedMinor + position.forCardsMinor).toBe(position.balanceMinor);
  });

  it("un ajuste no es gasto ni ingreso: no mueve topes ni el resumen de la semana", async () => {
    const { service } = setup();
    await service.start("sample");
    const week = budgetRange("2026-12-06", "week", 0);
    const summary = (data: LedgerData) => periodSummary(data.categories, data.movements, computeBalances(data).reversed, data.accounts, week, "week");
    const budgets = (data: LedgerData) => budgetStatuses(data.categories, data.movements, computeBalances(data).reversed, data.accounts, "2026-12-06", 0);
    const before = await service.load();
    const summaryBefore = summary(before);
    const budgetsBefore = budgets(before);
    const balances = computeBalances(before);
    await service.reconcile({ date: "2026-12-06", counts: { cash: balances.accounts.cash - 50_00, debit: balances.accounts.debit + 1_000_00 }, releaseStashes: false });
    const after = await service.load();
    expect(summary(after)).toEqual(summaryBefore);
    expect(budgets(after)).toEqual(budgetsBefore);
  });

  it("sin diferencias no registra nada; se puede cancelar un ajuste; no acepta montos negativos", async () => {
    const { service } = setup();
    await service.start("sample");
    const data = await service.load();
    const balances = computeBalances(data);
    expect(reconcileDrafts(data, { date: "2026-12-06", counts: { cash: balances.accounts.cash }, releaseStashes: false })).toEqual([]);

    // Si los apartados se quedan, no se puede contar menos de lo apartado en esa cuenta.
    await expect(service.reconcile({ date: "2026-12-06", counts: { cash: 0 }, releaseStashes: false })).rejects.toMatchObject({ code: "INVALID_COUNT" });
    const { movements } = await service.reconcile({ date: "2026-12-06", counts: { cash: 0 }, releaseStashes: true });
    expect(computeBalances(await service.load()).accounts.cash).toBe(0);
    await service.cancel(movements.find((movement) => movement.kind === "adjustment")!.id, "2026-12-06");
    expect(computeBalances(await service.load()).accounts.cash).toBe(balances.accounts.cash);

    await expect(service.reconcile({ date: "2026-12-06", counts: { cash: -1 }, releaseStashes: false })).rejects.toMatchObject({ code: "INVALID_COUNT" });
    await expect(service.reconcile({ date: "2026-12-06", counts: { nope: 1 }, releaseStashes: false })).rejects.toMatchObject({ code: "INVALID_COUNT" });
  });
});
