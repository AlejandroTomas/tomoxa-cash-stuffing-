import { defaultConcept, draftFromForm, formFieldOf, type MovementForm } from "../domain/movementForm";
import { SEED_ACCOUNTS, SEED_CATEGORIES, SEED_STASHES } from "../domain/seed";

const names = { accounts: SEED_ACCOUNTS, categories: SEED_CATEGORIES, stashes: SEED_STASHES };
const form = (values: Partial<MovementForm>): MovementForm => ({
  kind: "expense",
  amount: "250",
  concept: "",
  date: "2026-12-06",
  accountId: "cash",
  toAccountId: "",
  categoryId: "cat-transporte",
  stashId: "",
  installments: "1",
  splits: [],
  ...values,
});

describe("formulario de registro", () => {
  it("gasto: el concepto vacío toma el nombre de la categoría", () => {
    expect(draftFromForm(form({}), names)).toEqual({ drafts: [{ kind: "expense", date: "2026-12-06", concept: "Transporte", amountMinor: 250_00, accountId: "cash", categoryId: "cat-transporte" }] });
  });

  it("gasto con tarjeta a meses; con efectivo nunca lleva meses", () => {
    expect(draftFromForm(form({ accountId: "visa", installments: "6", amount: "6000" }), names)).toMatchObject({ drafts: [{ accountId: "visa", installments: 6 }] });
    expect(draftFromForm(form({ installments: "6" }), names)).toMatchObject({ drafts: [expect.not.objectContaining({ installments: expect.anything() })] });
  });

  it("gasto de un apartado solo con efectivo o débito", () => {
    expect(draftFromForm(form({ stashId: "stash-emergencias" }), names)).toMatchObject({ drafts: [{ stashId: "stash-emergencias" }] });
    expect(draftFromForm(form({ accountId: "visa", stashId: "stash-emergencias" }), names)).toMatchObject({ drafts: [expect.not.objectContaining({ stashId: expect.anything() })] });
  });

  it("pago dividido: suma exacta y sin repetir cuenta", () => {
    const split = form({ splits: [{ accountId: "cash", amount: "100" }, { accountId: "visa", amount: "150" }] });
    expect(draftFromForm(split, names)).toMatchObject({ drafts: [{ accountId: "cash", amountMinor: 100_00 }, { accountId: "visa", amountMinor: 150_00 }] });
    expect(draftFromForm({ ...split, splits: [{ accountId: "cash", amount: "100" }, { accountId: "visa", amount: "100" }] }, names)).toMatchObject({ field: "root" });
    expect(draftFromForm({ ...split, splits: [{ accountId: "cash", amount: "100" }, { accountId: "cash", amount: "150" }] }, names)).toMatchObject({ field: "splits.1.accountId" });
  });

  it("retiro, depósito, pago de tarjeta y apartar con concepto propio", () => {
    expect(defaultConcept({ kind: "transfer", accountId: "debit", toAccountId: "cash", categoryId: "", stashId: "" }, names)).toBe("Retiro de efectivo");
    expect(defaultConcept({ kind: "transfer", accountId: "cash", toAccountId: "debit", categoryId: "", stashId: "" }, names)).toBe("Depósito a débito");
    expect(draftFromForm(form({ kind: "cardPayment", accountId: "debit", toAccountId: "visa" }), names)).toMatchObject({ drafts: [{ kind: "cardPayment", concept: "Pago de Tarjeta de crédito" }] });
    expect(draftFromForm(form({ kind: "setAside", accountId: "cash", stashId: "stash-ahorro" }), names)).toMatchObject({ drafts: [{ kind: "setAside", concept: "Apartar en Ahorros", stashId: "stash-ahorro" }] });
  });

  it("señala el campo que falta o está mal", () => {
    expect(draftFromForm(form({ amount: "abc" }), names)).toMatchObject({ field: "amount" });
    expect(draftFromForm(form({ categoryId: "" }), names)).toMatchObject({ field: "categoryId" });
    expect(draftFromForm(form({ accountId: "" }), names)).toMatchObject({ field: "accountId" });
    expect(draftFromForm(form({ kind: "income", accountId: "debit" }), names)).toMatchObject({ drafts: [{ kind: "income", concept: "Ingreso" }] });
    expect(formFieldOf({ code: "INSUFFICIENT_FUNDS", field: "amountMinor", message: "" })).toBe("amount");
    expect(formFieldOf({ code: "UNKNOWN_CATEGORY", field: "categoryId", message: "" })).toBe("categoryId");
  });
});
