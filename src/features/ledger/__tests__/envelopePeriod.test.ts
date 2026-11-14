import { computeBalances } from "../domain/balances";
import { budgetGoal, budgetRange, budgetStatus } from "../domain/budget";
import { envelopePeriodSummary } from "../domain/envelopePeriod";
import { checkMovement, checkMovements, checkNewMovement } from "../domain/validation";
import { ENVELOPE_PALETTE, envelopeColor, normalizeEnvelopeColor, normalizeEnvelopes } from "../domain/palette";
import { SEED_ACCOUNTS, SEED_ENVELOPES, seedMovements } from "../domain/seed";
import type { Account, Envelope, Movement } from "../domain/types";

const m = (fields: Partial<Movement> & Pick<Movement, "kind" | "amountMinor" | "date">): Movement => ({ id: `x${Math.random()}`, createdAt: `${fields.date}T00:00:00Z`, concept: "x", ...fields });

const accounts: Account[] = [
  { id: "debit", name: "BBVA", kind: "debit", archived: false },
  { id: "visa", name: "Visa", kind: "credit", archived: false, card: { cutoffDay: 5, paymentDays: 20, reserveEnvelopeId: "visa-reserve" } },
];

describe("budgetRange: quincena", () => {
  it("va del 1 al 15 y del 16 a fin de mes", () => {
    expect(budgetRange("2026-11-01", "fortnight", 1)).toEqual({ start: "2026-11-01", end: "2026-11-15" });
    expect(budgetRange("2026-11-15", "fortnight", 1)).toEqual({ start: "2026-11-01", end: "2026-11-15" });
    expect(budgetRange("2026-11-16", "fortnight", 1)).toEqual({ start: "2026-11-16", end: "2026-11-30" });
    expect(budgetRange("2028-02-20", "fortnight", 1)).toEqual({ start: "2028-02-16", end: "2028-02-29" });
  });
});

describe("envelopePeriodSummary", () => {
  // Semana del lunes 9 al domingo 15 de noviembre de 2026; hoy es jueves 12.
  const movements = [
    m({ kind: "income", amountMinor: 500000, date: "2026-11-02", accountId: "debit", envelopeId: "available" }),
    m({ kind: "assignment", amountMinor: 100000, date: "2026-11-03", envelopeId: "available", toEnvelopeId: "food" }), // semana pasada
    m({ kind: "expense", amountMinor: 70000, date: "2026-11-05", accountId: "debit", envelopeId: "food" }), // semana pasada
    m({ kind: "assignment", amountMinor: 120000, date: "2026-11-09", envelopeId: "available", toEnvelopeId: "food" }),
    m({ kind: "expense", amountMinor: 30000, date: "2026-11-10", accountId: "debit", envelopeId: "food" }),
    m({ kind: "expense", amountMinor: 20000, date: "2026-11-11", accountId: "visa", envelopeId: "food", reserveEnvelopeId: "visa-reserve" }),
    m({ kind: "assignment", amountMinor: 10000, date: "2026-11-11", envelopeId: "food", toEnvelopeId: "fun" }),
    m({ id: "oops", kind: "expense", amountMinor: 99900, date: "2026-11-12", accountId: "debit", envelopeId: "food" }),
    m({ kind: "reversal", amountMinor: 99900, date: "2026-11-12", reversalOf: "oops" }),
  ];
  const envelopes: Envelope[] = ["available", "food", "fun", "visa-reserve"].map((id, order) => ({ id, name: id, description: "", color: "#635bff", icon: "wallet", order, archived: false }));
  const balances = computeBalances({ accounts, envelopes, movements });
  const context = { movements, accounts, reversed: balances.reversed, today: "2026-11-12", weekStartsOn: 1 as const };

  it("venías con + apartaste − pasaste − gastaste = te queda (y cuadra con el saldo)", () => {
    const food = envelopePeriodSummary("food", "week", context);
    expect(food).toMatchObject({ start: "2026-11-09", end: "2026-11-15", openingMinor: 30000, inMinor: 120000, movedOutMinor: 10000, spentMinor: 50000, paidMinor: 0, closingMinor: 90000, daysLeft: 4, perDayMinor: 22500 });
    expect(food.closingMinor).toBe(balances.envelopes.food);
  });

  it("cuadra con el saldo de todos los sobres, también con los datos de ejemplo y en cualquier periodo", () => {
    for (const id of ["available", "food", "fun", "visa-reserve"]) {
      expect(envelopePeriodSummary(id, "week", context).closingMinor).toBe(balances.envelopes[id]);
    }
    const seed = seedMovements();
    const seedBalances = computeBalances({ accounts: SEED_ACCOUNTS, envelopes: SEED_ENVELOPES, movements: seed });
    for (const period of ["week", "fortnight", "month"] as const) {
      for (const envelope of SEED_ENVELOPES) {
        const summary = envelopePeriodSummary(envelope.id, period, { movements: seed, accounts: SEED_ACCOUNTS, reversed: seedBalances.reversed, today: "2026-11-12", weekStartsOn: 1 });
        expect(summary.closingMinor).toBe(seedBalances.envelopes[envelope.id]);
      }
    }
  });

  it("el pago de tarjeta se separa del gasto; sin saldo no hay monto por día", () => {
    const paid = [...movements, m({ kind: "cardPayment", amountMinor: 20000, date: "2026-11-12", accountId: "debit", toAccountId: "visa", reserveEnvelopeId: "visa-reserve" })];
    const reserve = envelopePeriodSummary("visa-reserve", "week", { ...context, movements: paid, reversed: computeBalances({ accounts, envelopes, movements: paid }).reversed });
    expect(reserve).toMatchObject({ inMinor: 20000, purchasesMinor: 20000, spentMinor: 0, paidMinor: 20000, closingMinor: 0, perDayMinor: null });
  });

  it("en la reserva separa las compras con tarjeta de lo apartado a mano", () => {
    const more = [...movements, m({ kind: "assignment", amountMinor: 5000, date: "2026-11-12", envelopeId: "available", toEnvelopeId: "visa-reserve" })];
    const reserve = envelopePeriodSummary("visa-reserve", "week", { ...context, movements: more });
    expect(reserve).toMatchObject({ inMinor: 25000, purchasesMinor: 20000 });
    expect(envelopePeriodSummary("food", "week", context).purchasesMinor).toBe(0);
  });
});

describe("compra con tarjeta desde su reserva", () => {
  const envelopes: Envelope[] = ["available", "food", "visa-reserve"].map((id, order) => ({ id, name: id === "visa-reserve" ? "Visa" : id, description: "", color: "#635bff", icon: "wallet", order, archived: false }));
  const snapshot = { accounts, envelopes, movements: [m({ kind: "income", amountMinor: 100000, date: "2026-11-02", accountId: "debit", envelopeId: "available" })] };
  const fromReserve = { kind: "expense" as const, amountMinor: 29900, date: "2026-11-08", concept: "Telcel", accountId: "visa", envelopeId: "visa-reserve", reserveEnvelopeId: "visa-reserve" };

  it("no se registra: el sobre es para qué fue y la reserva se llena sola", () => {
    expect(checkNewMovement(fromReserve, snapshot)).toMatchObject({ code: "RESERVE_AS_CATEGORY", field: "envelopeId" });
    expect(checkMovements([fromReserve], snapshot)?.issue.code).toBe("RESERVE_AS_CATEGORY");
    expect(checkNewMovement({ ...fromReserve, envelopeId: "food" }, snapshot)).toBeNull();
  });

  it("pero lo que ya está en el libro o en un respaldo sigue siendo válido", () => {
    expect(checkMovement(fromReserve, snapshot)).toBeNull();
  });
});

describe("budgetGoal", () => {
  const food: Envelope = { id: "food", name: "Comida", description: "", color: "#635bff", icon: "wallet", order: 0, archived: false, budget: { amountMinor: 100000, period: "week" } };
  const spend = (amountMinor: number) => [m({ kind: "expense", amountMinor, date: "2026-11-10", accountId: "debit", envelopeId: "food" })];

  it("dice cuánto falta por apartar, si ya se cubrió o si se gastó de más", () => {
    expect(budgetGoal(budgetStatus(food, 20000, spend(30000), {}, "2026-11-12", 1)!)).toEqual({ tone: "short", text: "Te faltan $ 500.00 por apartar" });
    expect(budgetGoal(budgetStatus(food, 70000, spend(30000), {}, "2026-11-12", 1)!)).toEqual({ tone: "done", text: "Meta semanal cubierta" });
    expect(budgetGoal(budgetStatus(food, 0, spend(130000), {}, "2026-11-12", 1)!)).toEqual({ tone: "over", text: "Gastaste $ 300.00 más que tu meta semanal" });
  });
});

describe("palette", () => {
  it("traduce la paleta anterior a la viva y deja igual la vigente", () => {
    expect(normalizeEnvelopeColor("#7F9FE6")).toBe("#2f6bff");
    expect(normalizeEnvelopeColor("#635bff")).toBe("#635bff");
    const [envelope] = normalizeEnvelopes([{ ...SEED_ENVELOPES[0], color: "#ee8586" }]);
    expect(envelope.color).toBe("#f03e6e");
    expect(SEED_ENVELOPES.every((seed) => ENVELOPE_PALETTE.includes(seed.color))).toBe(true);
  });

  it("cada color tiene degradado y tinta; uno desconocido degrada hacia sí mismo", () => {
    expect(envelopeColor("#ffb21e")).toMatchObject({ to: "#ffd84d", ink: "dark" });
    expect(envelopeColor("#123456")).toEqual({ hex: "#123456", name: "", to: "#123456", ink: "light" });
  });
});
