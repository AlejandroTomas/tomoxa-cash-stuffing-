import { computeBalances } from "../domain/balances";
import { balanceChanges, budgetChange } from "../domain/impact";
import type { Account, Category, LedgerSnapshot, Movement } from "../domain/types";

const accounts: Account[] = [
  { id: "cash", name: "Efectivo", kind: "cash", archived: false },
  { id: "debit", name: "Débito", kind: "debit", archived: false },
  { id: "visa", name: "Visa", kind: "credit", archived: false, card: { cutoffDay: 15, paymentDays: 20, payFromAccountId: "debit" } },
];
const categories: Category[] = [{ id: "transporte", name: "Transporte", color: "#0e9f6e", icon: "bus", order: 0, archived: false, budget: { amountMinor: 500_00, period: "week" } }];

let n = 0;
const at = (date: string, fields: Omit<Movement, "id" | "date" | "createdAt" | "concept">): Movement => ({ id: `m${++n}`, date, createdAt: `${date}T1${n % 10}:00:00.000Z`, concept: `m${n}`, ...fields });

// Domingo 6 dic: entran $500 en efectivo. Lunes $50 y martes $60 en pasajes; jueves gasolina $400 con tarjeta.
const income = at("2026-12-06", { kind: "income", amountMinor: 500_00, accountId: "cash" });
const monday = at("2026-12-07", { kind: "expense", amountMinor: 50_00, accountId: "cash", categoryId: "transporte" });
const tuesday = at("2026-12-08", { kind: "expense", amountMinor: 60_00, accountId: "cash", categoryId: "transporte" });
const gas = at("2026-12-10", { kind: "expense", amountMinor: 400_00, accountId: "visa", categoryId: "transporte" });
const snapshot: LedgerSnapshot = { accounts, categories, stashes: [], movements: [income, monday, tuesday, gas] };
const reversed = computeBalances(snapshot).reversed;

describe("qué cambió un movimiento", () => {
  it("el martes: tenías $450 en efectivo, te quedaron $390 (hoy $390)", () => {
    expect(balanceChanges(snapshot, tuesday)).toEqual([{ target: "account", id: "cash", beforeMinor: 450_00, afterMinor: 390_00, nowMinor: 390_00 }]);
  });

  it("la gasolina con tarjeta no toca el efectivo: sube la deuda", () => {
    expect(balanceChanges(snapshot, gas)).toEqual([{ target: "debt", id: "visa", beforeMinor: 0, afterMinor: 400_00, nowMinor: 400_00 }]);
  });

  it("el tope de la semana: llevabas $110 de $500 y con la gasolina $510", () => {
    expect(budgetChange(snapshot, tuesday, reversed, 0)).toMatchObject({ beforeMinor: 50_00, afterMinor: 110_00, budgetMinor: 500_00, range: { start: "2026-12-06", end: "2026-12-12" } });
    expect(budgetChange(snapshot, gas, reversed, 0)).toMatchObject({ beforeMinor: 110_00, afterMinor: 510_00 });
    expect(budgetChange(snapshot, income, reversed, 0)).toBeNull();
  });

  it("una cancelación muestra lo que regresó; el gasto cancelado ya no cuenta en el tope", () => {
    const cancel = at("2026-12-11", { kind: "reversal", amountMinor: 60_00, reversalOf: tuesday.id });
    const withCancel = { ...snapshot, movements: [...snapshot.movements, cancel] };
    const nowReversed = computeBalances(withCancel).reversed;
    expect(balanceChanges(withCancel, cancel)).toEqual([{ target: "account", id: "cash", beforeMinor: 390_00, afterMinor: 450_00, nowMinor: 450_00 }]);
    expect(budgetChange(withCancel, tuesday, nowReversed, 0)).toBeNull();
    expect(budgetChange(withCancel, gas, nowReversed, 0)).toMatchObject({ beforeMinor: 50_00, afterMinor: 450_00 });
  });
});
