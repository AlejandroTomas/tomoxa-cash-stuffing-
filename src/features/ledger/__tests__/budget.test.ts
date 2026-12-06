import { computeBalances } from "../domain/balances";
import { budgetPhrase, budgetRange, budgetStatuses, periodSummary, previousRange, rangeLabel } from "../domain/budget";
import { formatMinor } from "../domain/money";
import { SEED_ACCOUNTS, SEED_CATEGORIES, SEED_STASHES, seedMovements } from "../domain/seed";

const movements = seedMovements();
const { reversed } = computeBalances({ accounts: SEED_ACCOUNTS, stashes: SEED_STASHES, movements });

describe("periodos", () => {
  it("semana de domingo a sábado o de lunes a domingo", () => {
    expect(budgetRange("2026-12-03", "week", 0)).toEqual({ start: "2026-11-29", end: "2026-12-05" });
    expect(budgetRange("2026-12-06", "week", 0)).toEqual({ start: "2026-12-06", end: "2026-12-12" });
    expect(budgetRange("2026-12-06", "week", 1)).toEqual({ start: "2026-11-30", end: "2026-12-06" });
    expect(previousRange("2026-12-03", "week", 0)).toEqual({ start: "2026-11-22", end: "2026-11-28" });
  });

  it("quincena y mes", () => {
    expect(budgetRange("2026-02-20", "fortnight", 0)).toEqual({ start: "2026-02-16", end: "2026-02-28" });
    expect(budgetRange("2026-02-05", "month", 0)).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(previousRange("2026-03-10", "fortnight", 0)).toEqual({ start: "2026-02-16", end: "2026-02-28" });
  });

  it("etiqueta corta", () => {
    expect(rangeLabel({ start: "2026-11-29", end: "2026-12-05" })).toBe("29 nov – 5 dic");
    expect(rangeLabel({ start: "2026-12-06", end: "2026-12-12" })).toBe("6 – 12 dic");
  });
});

describe("tope de una categoría", () => {
  it("cuenta todo lo gastado (efectivo y tarjeta) y lo separa por forma de pago", () => {
    // Semana 29 nov – 5 dic: gasolina $450 con tarjeta y pasajes $90 en efectivo.
    const transport = budgetStatuses(SEED_CATEGORIES, movements, reversed, SEED_ACCOUNTS, "2026-12-05", 0).find((status) => status.category.id === "cat-transporte");
    expect(transport).toMatchObject({ spentMinor: 540_00, byMethod: { cash: 90_00, credit: 450_00, debit: 0 }, remainingMinor: 460_00, start: "2026-11-29", end: "2026-12-05" });
  });

  it("dice cuánto queda o cuánto te pasaste", () => {
    expect(budgetPhrase({ remainingMinor: 450_00 }, formatMinor).text).toBe("Te quedan $\u00a0450.00");
    expect(budgetPhrase({ remainingMinor: -300_00 }, formatMinor)).toEqual({ tone: "over", text: "Te pasaste $\u00a0300.00" });
    expect(budgetPhrase({ remainingMinor: 0 }, formatMinor).tone).toBe("near");
  });

  it("los cancelados no cuentan", () => {
    const gas = movements.find((movement) => movement.concept === "Gasolina" && movement.date === "2026-11-30");
    if (!gas) throw new Error("falta la gasolina del ejemplo");
    const all = [...movements, { id: "rev", kind: "reversal" as const, date: "2026-12-05", createdAt: "2026-12-05T20:00:00.000Z", amountMinor: gas.amountMinor, concept: "x", reversalOf: gas.id }];
    const b = computeBalances({ accounts: SEED_ACCOUNTS, stashes: SEED_STASHES, movements: all });
    const transport = budgetStatuses(SEED_CATEGORIES, all, b.reversed, SEED_ACCOUNTS, "2026-12-05", 0).find((status) => status.category.id === "cat-transporte");
    expect(transport?.spentMinor).toBe(90_00);
  });
});

describe("resumen del periodo", () => {
  it("gasto total por forma de pago y por categoría, contra la suma de topes", () => {
    const summary = periodSummary(SEED_CATEGORIES, movements, reversed, SEED_ACCOUNTS, budgetRange("2026-12-05", "week", 0), "week");
    expect(summary.byMethod).toEqual({ cash: 90_00, debit: (240 + 450 + 380) * 100, credit: (450 + 6000) * 100 });
    expect(summary.spentMinor).toBe(summary.byMethod.cash + summary.byMethod.debit + summary.byMethod.credit);
    expect(summary.incomeMinor).toBe(4200_00);
    expect(summary.budgetMinor).toBe((1500 + 500 + 1000 + 600) * 100);
    expect(summary.categories[0].category.id).toBe("cat-casa");
    // Una categoría con tope aparece aunque no tenga gasto.
    expect(summary.categories.find((row) => row.category.id === "cat-despensa")).toMatchObject({ spentMinor: 0, budgetMinor: 1500_00 });
  });
});
