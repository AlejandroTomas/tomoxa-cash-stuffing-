import { computeBalances } from "../domain/balances";
import { compareMonths, dailySpending, lastMonths, monthRange, monthlyTotals, normalizeConcept, previousMonth, smallExpenses, spendingByAuthor, spendingByCategoryList } from "../domain/reports";
import { SEED_ACCOUNTS, SEED_STASHES, seedMovements } from "../domain/seed";
import type { Movement } from "../domain/types";

const movements = seedMovements();
const { reversed } = computeBalances({ accounts: SEED_ACCOUNTS, stashes: SEED_STASHES, movements });

describe("reportes", () => {
  it("meses y rangos", () => {
    expect(lastMonths("2026-11-13", 3)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(monthRange("2026-02")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
  });

  it("ingresos y gastos por mes (una compra a meses cuenta completa)", () => {
    const [november, december] = monthlyTotals(movements, reversed, ["2026-11", "2026-12"]);
    expect(november.incomeMinor).toBe((8000 + 1500 + 4200 + 4200) * 100);
    expect(november.expenseMinor).toBe(Math.round((219 + 150 + 820 + 400 + 180 + 260 + 4500 + 120 + 350 + 215.9 + 1100 + 450) * 100));
    expect(december.expenseMinor).toBe((240 + 90 + 450 + 6000 + 380) * 100);
    expect(november.netMinor).toBe(november.incomeMinor - november.expenseMinor);
  });

  it("los cancelados no cuentan", () => {
    const rent = movements.find((movement) => movement.concept === "Renta") as Movement;
    const extra: Movement = { id: "rev", kind: "reversal", date: rent.date, createdAt: "2026-12-06T00:00:00.000Z", amountMinor: rent.amountMinor, concept: "x", reversalOf: rent.id };
    const all = [...movements, extra];
    const b = computeBalances({ accounts: SEED_ACCOUNTS, stashes: SEED_STASHES, movements: all });
    const before = spendingByCategoryList(movements, reversed, "2026-11-01", "2026-11-30").find((row) => row.categoryId === "cat-casa")?.amountMinor ?? 0;
    const after = spendingByCategoryList(all, b.reversed, "2026-11-01", "2026-11-30").find((row) => row.categoryId === "cat-casa")?.amountMinor ?? 0;
    expect(before - after).toBe(rent.amountMinor);
  });

  it("compara contra el mes anterior", () => {
    const transport = compareMonths(movements, reversed, "2026-12").find((row) => row.categoryId === "cat-transporte");
    expect(transport).toMatchObject({ currentMinor: 90_00, previousMinor: (150 + 400 + 120 + 450) * 100 });
  });

  it("gasto por día y gastos hormiga", () => {
    expect(dailySpending(movements, reversed, "2026-12-04", "2026-12-04")).toEqual({ "2026-12-04": { amountMinor: 6000_00, count: 1 } });
    const ants = smallExpenses(movements, reversed, "2026-11-01", "2026-11-30");
    expect(ants.top[0]).toMatchObject({ concept: "Pasajes", count: 2, totalMinor: 270_00 });
    expect(ants.share).toBeGreaterThan(0);
  });

  it("agrupa conceptos sin acentos ni números", () => {
    expect(normalizeConcept("OXXO #1234 Café")).toBe("oxxo cafe");
    expect(normalizeConcept("NETFLIX.COM MX")).toBe("netflix");
  });

  it("gasto por quien registró", () => {
    const tagged = movements.map((movement, index) => ({ ...movement, createdBy: index % 2 ? "a" : "b" }));
    expect(Object.keys(spendingByAuthor(tagged, reversed, "2026-11-01", "2026-12-31")).sort()).toEqual(["a", "b"]);
  });
});
