import { computeBalances } from "../domain/balances";
import { compareMonths, dailySpending, lastMonths, monthRange, monthlyTotals, normalizeConcept, previousMonth, smallExpenses, spendingByAuthor, spendingByEnvelope } from "../domain/reports";
import { SEED_ACCOUNTS, SEED_ENVELOPES, seedMovements } from "../domain/seed";
import type { Movement } from "../domain/types";

const movements = seedMovements();
const { reversed } = computeBalances({ accounts: SEED_ACCOUNTS, envelopes: SEED_ENVELOPES, movements });

describe("reportes", () => {
  it("meses y rangos", () => {
    expect(lastMonths("2026-11-13", 3)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(monthRange("2026-02")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
  });

  it("ingresos y gastos por mes", () => {
    const [september] = monthlyTotals(movements, reversed, ["2026-09"]);
    expect(september.incomeMinor).toBe((4200 * 4 + 1500 * 4) * 100);
    expect(september.expenseMinor).toBe(Math.round((6500 + 219 + 450 + 399 + 486 + 488.4 + 230 + 215.9 + 48 + 350) * 100));
    expect(september.netMinor).toBe(september.incomeMinor - september.expenseMinor);
  });

  it("los cancelados no cuentan", () => {
    const rent = movements.find((movement) => movement.concept === "Renta")!;
    const extra: Movement = { id: "rev", kind: "reversal", date: rent.date, createdAt: "2026-12-01T00:00:00.000Z", amountMinor: rent.amountMinor, concept: "x", reversalOf: rent.id };
    const all = [...movements, extra];
    const b = computeBalances({ accounts: SEED_ACCOUNTS, envelopes: SEED_ENVELOPES, movements: all });
    const before = spendingByEnvelope(movements, reversed, "2026-09-01", "2026-09-30").find((row) => row.envelopeId === "available")!.amountMinor;
    const after = spendingByEnvelope(all, b.reversed, "2026-09-01", "2026-09-30").find((row) => row.envelopeId === "available")!.amountMinor;
    expect(before - after).toBe(rent.amountMinor);
  });

  it("compara contra el mes anterior", () => {
    const week = compareMonths(movements, reversed, "2026-10").find((row) => row.envelopeId === "week")!;
    expect(week.previousMinor).toBe(Math.round((486 + 488.4 + 215.9 + 350) * 100));
    expect(week.changeRatio).toBeCloseTo((week.currentMinor - week.previousMinor) / week.previousMinor);
  });

  it("gasto por día y gastos hormiga", () => {
    expect(dailySpending(movements, reversed, "2026-10-08", "2026-10-08")).toEqual({ "2026-10-08": { amountMinor: 25300, count: 2 } });
    const ants = smallExpenses(movements, reversed, "2026-10-01", "2026-10-31");
    expect(ants.count).toBe(7);
    expect(ants.top[0]).toMatchObject({ concept: "Taquería", count: 1, totalMinor: 14000 });
    expect(ants.top).toContainEqual({ concept: "Transporte", count: 2, totalMinor: 12000 });
    expect(ants.share).toBeGreaterThan(0);
    expect(ants.share).toBeLessThan(1);
  });

  it("agrupa conceptos sin acentos ni números", () => {
    expect(normalizeConcept("OXXO #1234 Café")).toBe("oxxo cafe");
    expect(normalizeConcept("NETFLIX.COM MX")).toBe("netflix");
  });

  it("gasto por quien registró", () => {
    const tagged = movements.map((movement, index) => ({ ...movement, createdBy: index % 2 ? "a" : "b" }));
    const totals = spendingByAuthor(tagged, reversed, "2026-09-01", "2026-10-31");
    expect(Object.keys(totals).sort()).toEqual(["a", "b"]);
  });
});
