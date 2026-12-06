import { accountPositions, computeBalances } from "../domain/balances";
import { cardStatement, cardSummaries, checkCardSettings, paymentDueSoon } from "../domain/cards";
import { billedThrough, deferredByCard, installmentAmount, installmentCutoffs, installmentPlans } from "../domain/installments";
import { SEED_ACCOUNTS, SEED_STASHES, seedMovements } from "../domain/seed";
import { cutoffDateIn, lastCutoffOnOrBefore, statementPeriodFor } from "../domain/statement";
import type { Account, CardSettings, Movement } from "../domain/types";

const visa = SEED_ACCOUNTS.find((account) => account.id === "visa") as Account & { card: CardSettings };
const movements = seedMovements();
const balances = computeBalances({ accounts: SEED_ACCOUNTS, stashes: SEED_STASHES, movements });

describe("cortes", () => {
  it("fechas reales de corte y pago", () => {
    expect(cutoffDateIn(2027, 1, 31)).toBe("2027-02-28");
    expect(statementPeriodFor("2026-11-18", 15, 20)).toEqual({ start: "2026-11-16", cutoff: "2026-12-15", due: "2027-01-04" });
    expect(lastCutoffOnOrBefore("2026-12-06", 15)).toBe("2026-11-15");
    expect(checkCardSettings({ cutoffDay: 0, paymentDays: 20 })?.field).toBe("cutoffDay");
  });

  it("el estado de cuenta cobra lo de antes del corte menos lo pagado", () => {
    // Corte 15 nov: solo el streaming del 14 nov ($219), pagado el 1 dic.
    expect(cardStatement(visa, movements, balances.reversed, "2026-11-20")).toMatchObject({ cutoff: "2026-11-15", due: "2026-12-05", amount: 219_00 });
    expect(cardStatement(visa, movements, balances.reversed, "2026-12-06")).toMatchObject({ amount: 0 });
    expect(paymentDueSoon({ cutoff: "", due: "", amount: 100, daysLeft: 3 })).toBe(true);
  });

  it("cuadrar la deuda también mueve el estado de cuenta", () => {
    const adjust = (direction: "up" | "down", date: string, amountMinor: number): Movement => ({ id: `adj-${direction}-${date}`, kind: "adjustment", date, createdAt: `${date}T12:00:00.000Z`, concept: "Ajuste de conteo", amountMinor, accountId: "visa", direction });
    // Debías $50 más desde antes del corte del 15 nov: se suma a lo que había que pagar.
    expect(cardStatement(visa, [...movements, adjust("up", "2026-11-10", 50_00)], balances.reversed, "2026-11-20")).toMatchObject({ amount: 269_00 });
    // Debías $100 menos: baja como si fuera un pago.
    expect(cardStatement(visa, [...movements, adjust("down", "2026-11-18", 100_00)], balances.reversed, "2026-11-20")).toMatchObject({ amount: 119_00 });
  });
});

describe("meses sin intereses", () => {
  it("mensualidades iguales; la última absorbe el redondeo", () => {
    expect([1, 2, 3].map((n) => installmentAmount(1000, 3, n))).toEqual([333, 333, 334]);
    expect(installmentCutoffs("2026-12-04", 15, 3)).toEqual(["2026-12-15", "2027-01-15", "2027-02-15"]);
  });

  it("lo que aún no se cobra no se reserva en el débito", () => {
    const pantalla = movements.find((movement: Movement) => movement.installments === 6) as Movement;
    expect(billedThrough(pantalla, 15, "2026-12-15")).toBe(1000_00);
    const today = installmentPlans(SEED_ACCOUNTS, movements, balances.reversed, "2026-12-06");
    expect(today).toHaveLength(1);
    expect(today[0]).toMatchObject({ billed: 0, deferredMinor: 6000_00, next: { number: 1, amountMinor: 1000_00, cutoff: "2026-12-15", due: "2027-01-04" } });
    const later = installmentPlans(SEED_ACCOUNTS, movements, balances.reversed, "2026-12-16");
    expect(later[0]).toMatchObject({ billed: 1, deferredMinor: 5000_00 });

    const [summary] = cardSummaries(SEED_ACCOUNTS, balances, movements, "2026-12-06");
    expect(summary.debt).toBe(Math.round((400 + 260 + 215.9 + 1100 + 450 + 6000) * 100));
    expect(summary.reserved).toBe(summary.debt - 6000_00);
    expect(summary.payFrom?.id).toBe("debit");

    const debit = accountPositions(SEED_ACCOUNTS, balances, deferredByCard(today)).find((position) => position.account.id === "debit");
    expect(debit?.forCardsMinor).toBe(summary.reserved);
  });
});
