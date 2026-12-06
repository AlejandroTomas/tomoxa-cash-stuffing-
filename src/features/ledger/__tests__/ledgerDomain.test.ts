import { accountPositions, cardReserves, computeBalances, freeIn, moneyTotals, stashTotal } from "../domain/balances";
import { DEFAULT_CATEGORIES } from "../domain/categories";
import type { Account, LedgerSnapshot, Movement, Stash } from "../domain/types";
import { checkMovement, checkMovements, type MovementDraft } from "../domain/validation";

const ACCOUNTS: Account[] = [
  { id: "cash", name: "Efectivo", kind: "cash", archived: false },
  { id: "debit", name: "Débito", kind: "debit", archived: false },
  { id: "visa", name: "Visa", kind: "credit", archived: false, card: { cutoffDay: 15, paymentDays: 20, payFromAccountId: "debit" } },
];
const STASHES: Stash[] = [{ id: "ahorro", name: "Ahorros", color: "#635bff", order: 0, archived: false }];
const T = "cat-transporte";

let n = 0;
const at = (draft: MovementDraft): Movement => ({ ...draft, id: `m${++n}`, createdAt: `${draft.date}T12:00:${String(n % 60).padStart(2, "0")}.000Z` });
const snapshot = (drafts: MovementDraft[]): LedgerSnapshot => ({ accounts: ACCOUNTS, categories: DEFAULT_CATEGORIES, stashes: STASHES, movements: drafts.map(at) });

const income = (amount: number, accountId = "debit"): MovementDraft => ({ kind: "income", date: "2026-11-29", concept: "Ingreso", amountMinor: amount, accountId });
const spend = (amount: number, accountId: string, categoryId = T, extra: Partial<MovementDraft> = {}): MovementDraft => ({ kind: "expense", date: "2026-12-01", concept: "Gasto", amountMinor: amount, accountId, categoryId, ...extra });

/** Valida cada uno con los anteriores y devuelve el libro. */
function apply(drafts: MovementDraft[]): LedgerSnapshot {
  let book: LedgerSnapshot = snapshot([]);
  for (const draft of drafts) {
    expect(checkMovement(draft, book)).toBeNull();
    book = { ...book, movements: [...book.movements, at(draft)] };
  }
  return book;
}

describe("efectivo y débito separados", () => {
  it("la gasolina con tarjeta no toca el efectivo: se reserva en el débito", () => {
    const book = apply([
      income(1000_00, "cash"),
      income(5000_00, "debit"),
      spend(150_00, "cash"), // pasajes
      spend(400_00, "visa"), // gasolina con tarjeta
    ]);
    const balances = computeBalances(book);
    // El efectivo de la app es el de la mano: solo bajaron los pasajes.
    expect(balances.accounts.cash).toBe(850_00);
    expect(balances.accounts.debit).toBe(5000_00);
    expect(balances.debt.visa).toBe(400_00);
    // Los $400 quedan reservados en el débito, que es con lo que se paga la tarjeta.
    expect(cardReserves(ACCOUNTS, balances)).toEqual({ debit: 400_00 });
    expect(freeIn(ACCOUNTS, balances, "debit")).toBe(4600_00);
    expect(freeIn(ACCOUNTS, balances, "cash")).toBe(850_00);
  });

  it("pagar la tarjeta baja el débito y la deuda; lo libre no cambia", () => {
    const book = apply([income(5000_00), spend(400_00, "visa"), { kind: "cardPayment", date: "2026-12-05", concept: "Pago", amountMinor: 400_00, accountId: "debit", toAccountId: "visa" }]);
    const balances = computeBalances(book);
    expect(balances.accounts.debit).toBe(4600_00);
    expect(balances.debt.visa).toBe(0);
    expect(freeIn(ACCOUNTS, balances, "debit")).toBe(4600_00);
  });

  it("pagar la tarjeta en efectivo libera lo reservado en el débito", () => {
    const book = apply([income(500_00, "cash"), income(1000_00), spend(400_00, "visa"), { kind: "cardPayment", date: "2026-12-05", concept: "Pago", amountMinor: 400_00, accountId: "cash", toAccountId: "visa" }]);
    const balances = computeBalances(book);
    expect(balances.accounts.cash).toBe(100_00);
    expect(freeIn(ACCOUNTS, balances, "debit")).toBe(1000_00);
  });

  it("un retiro pasa dinero del débito al efectivo", () => {
    const book = apply([income(1000_00), { kind: "transfer", date: "2026-12-01", concept: "Retiro", amountMinor: 300_00, accountId: "debit", toAccountId: "cash" }]);
    expect(computeBalances(book).accounts).toEqual({ cash: 300_00, debit: 700_00 });
  });

  it("si el débito no cubre la tarjeta, lo libre queda en negativo (se avisa, no se bloquea)", () => {
    const book = apply([income(100_00), spend(400_00, "visa")]);
    const [, debit] = accountPositions(ACCOUNTS, computeBalances(book));
    expect(debit).toMatchObject({ balanceMinor: 100_00, forCardsMinor: 400_00, freeMinor: -300_00 });
  });
});

describe("apartados", () => {
  const aside = (amount: number, accountId: string): MovementDraft => ({ kind: "setAside", date: "2026-12-01", concept: "Apartar", amountMinor: amount, accountId, stashId: "ahorro" });

  it("un apartado puede tener parte en efectivo y parte en débito", () => {
    const book = apply([income(2000_00, "cash"), income(5000_00), aside(1000_00, "cash"), aside(2000_00, "debit")]);
    const balances = computeBalances(book);
    expect(balances.stashes.ahorro).toEqual({ cash: 1000_00, debit: 2000_00 });
    expect(stashTotal(balances, "ahorro")).toBe(3000_00);
    expect(freeIn(ACCOUNTS, balances, "cash")).toBe(1000_00);
    // Siempre: libre + apartado + para tarjetas = saldo.
    for (const position of accountPositions(ACCOUNTS, balances)) expect(position.freeMinor + position.stashedMinor + position.forCardsMinor).toBe(position.balanceMinor);
    expect(moneyTotals(accountPositions(ACCOUNTS, balances), balances)).toMatchObject({ cash: { balanceMinor: 2000_00, freeMinor: 1000_00 }, stashedMinor: 3000_00 });
  });

  it("solo se aparta de lo libre", () => {
    const book = apply([income(1000_00), spend(800_00, "visa")]);
    expect(checkMovement(aside(300_00, "debit"), book)).toMatchObject({ code: "INSUFFICIENT_FUNDS", field: "amountMinor" });
    expect(checkMovement(aside(200_00, "debit"), book)).toBeNull();
  });

  it("sacar o gastar de un apartado no puede dejarlo en negativo", () => {
    const book = apply([income(1000_00, "cash"), aside(500_00, "cash")]);
    expect(checkMovement({ kind: "release", date: "2026-12-02", concept: "Sacar", amountMinor: 600_00, accountId: "cash", stashId: "ahorro" }, book)).toMatchObject({ code: "INSUFFICIENT_FUNDS" });
    expect(checkMovement(spend(300_00, "cash", "cat-salud", { stashId: "ahorro" }), book)).toBeNull();
    // El apartado está en efectivo: no se puede gastar "de él" con débito.
    expect(checkMovement(spend(300_00, "debit", "cat-salud", { stashId: "ahorro" }), apply([income(1000_00, "cash"), income(1000_00), aside(500_00, "cash")]))).toMatchObject({ code: "INSUFFICIENT_FUNDS" });
  });

  it("con tarjeta no se gasta de un apartado", () => {
    const book = apply([income(1000_00), aside(500_00, "debit")]);
    expect(checkMovement(spend(100_00, "visa", T, { stashId: "ahorro" }), book)).toMatchObject({ code: "WRONG_ACCOUNT_KIND", field: "stashId" });
  });
});

describe("reglas", () => {
  it("el efectivo y el débito nunca quedan en negativo", () => {
    const book = apply([income(100_00, "cash")]);
    expect(checkMovement(spend(150_00, "cash"), book)).toMatchObject({ code: "INSUFFICIENT_FUNDS", message: expect.stringContaining("Efectivo") });
  });

  it("un gasto necesita categoría activa", () => {
    const book = apply([income(100_00)]);
    expect(checkMovement({ ...spend(10_00, "debit"), categoryId: undefined }, book)).toMatchObject({ code: "UNKNOWN_CATEGORY" });
    const archived = { ...book, categories: book.categories.map((category) => ({ ...category, archived: category.id === T })) };
    expect(checkMovement(spend(10_00, "debit"), archived)).toMatchObject({ code: "ARCHIVED", field: "categoryId" });
  });

  it("no paga de más la tarjeta", () => {
    const book = apply([income(1000_00), spend(100_00, "visa")]);
    expect(checkMovement({ kind: "cardPayment", date: "2026-12-05", concept: "Pago", amountMinor: 150_00, accountId: "debit", toAccountId: "visa" }, book)).toMatchObject({ code: "OVERPAYMENT" });
  });

  it("rechaza campos que no le tocan al tipo", () => {
    const book = apply([income(1000_00)]);
    expect(checkMovement({ ...income(10_00), categoryId: T }, book)).toMatchObject({ code: "WRONG_ACCOUNT_KIND", field: "form" });
  });

  it("meses sin intereses solo con tarjeta", () => {
    const book = apply([income(1000_00)]);
    expect(checkMovement(spend(600_00, "debit", T, { installments: 3 }), book)).toMatchObject({ code: "INVALID_INSTALLMENTS" });
    expect(checkMovement(spend(600_00, "visa", T, { installments: 3 }), book)).toBeNull();
  });

  it("cancelar devuelve todo y solo una vez; no deja cuentas en negativo", () => {
    const book = apply([income(1000_00, "cash"), spend(200_00, "cash")]);
    const [, expense] = book.movements;
    const reversal: MovementDraft = { kind: "reversal", date: "2026-12-02", concept: "Cancelación", amountMinor: 200_00, reversalOf: expense.id };
    expect(checkMovement(reversal, book)).toBeNull();
    const after = { ...book, movements: [...book.movements, at(reversal)] };
    expect(computeBalances(after).accounts.cash).toBe(1000_00);
    expect(checkMovement(reversal, after)).toMatchObject({ code: "ALREADY_REVERSED" });
    // Cancelar el ingreso dejaría el efectivo en negativo.
    const [first] = book.movements;
    expect(checkMovement({ kind: "reversal", date: "2026-12-02", concept: "x", amountMinor: 1000_00, reversalOf: first.id }, book)).toMatchObject({ code: "INSUFFICIENT_FUNDS" });
  });

  it("un pago dividido se valida en orden", () => {
    const book = apply([income(100_00, "cash")]);
    const parts = [spend(100_00, "cash"), spend(50_00, "visa")];
    expect(checkMovements(parts, book)).toBeNull();
    expect(checkMovements([spend(100_00, "cash"), spend(50_00, "cash")], book)).toMatchObject({ index: 1, issue: { code: "INSUFFICIENT_FUNDS" } });
  });
});
