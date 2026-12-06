import { createBackup, parseBackup } from "../domain/backup";
import { checkContents } from "../domain/backup";
import { computeBalances } from "../domain/balances";
import { legacyEnvelopeBalances, migrateLegacy, type LegacyContents, type LegacyMovement } from "../domain/legacy";

const AT = "2026-12-06T10:00:00.000Z";

let n = 0;
const m = (movement: Omit<LegacyMovement, "id" | "createdAt" | "concept">, concept = "x"): LegacyMovement => ({
  ...movement,
  concept,
  id: `v1-${++n}`,
  createdAt: `${movement.date}T12:00:${String(n).padStart(2, "0")}.000Z`,
});

/** Un libro de sobres con todo lo que existía: repartos, tarjeta con reserva, meses, pago, retiro, cancelaciones y pago dividido. */
function legacyBook(): LegacyContents {
  n = 0;
  const movements: LegacyMovement[] = [
    m({ kind: "income", date: "2026-11-01", amountMinor: 10000_00, accountId: "debit", envelopeId: "available" }, "Nómina"),
    m({ kind: "income", date: "2026-11-01", amountMinor: 1500_00, accountId: "cash", envelopeId: "available" }, "Efectivo"),
    m({ kind: "assignment", date: "2026-11-02", amountMinor: 1000_00, envelopeId: "available", toEnvelopeId: "gas" }, "Reparto"),
    m({ kind: "assignment", date: "2026-11-02", amountMinor: 3000_00, envelopeId: "available", toEnvelopeId: "savings" }, "Ahorro"),
    m({ kind: "expense", date: "2026-11-03", amountMinor: 400_00, accountId: "visa", envelopeId: "gas", reserveEnvelopeId: "card" }, "Gasolina"),
    m({ kind: "expense", date: "2026-11-03", amountMinor: 150_00, accountId: "cash", envelopeId: "gas" }, "Pasajes"),
    m({ kind: "expense", date: "2026-11-04", amountMinor: 3000_00, accountId: "visa", envelopeId: "available", installments: 3 }, "Tele"),
    m({ kind: "assignment", date: "2026-11-05", amountMinor: 1000_00, envelopeId: "available", toEnvelopeId: "card", installmentOf: "v1-7", installmentNumber: 1 }, "Mensualidad"),
    m({ kind: "cardPayment", date: "2026-11-06", amountMinor: 400_00, accountId: "debit", toAccountId: "visa", reserveEnvelopeId: "card" }, "Pago"),
    m({ kind: "accountTransfer", date: "2026-11-07", amountMinor: 500_00, accountId: "debit", toAccountId: "cash" }, "Retiro"),
    m({ kind: "expense", date: "2026-11-08", amountMinor: 300_00, accountId: "cash", envelopeId: "gas", splitId: "s1" }, "Súper"),
    m({ kind: "expense", date: "2026-11-08", amountMinor: 200_00, accountId: "debit", envelopeId: "gas", splitId: "s1" }, "Súper"),
  ];
  // Cancelaciones: una de un reparto (se descarta con él) y una de un gasto (se conserva).
  movements.push(m({ kind: "reversal", date: "2026-11-09", amountMinor: 3000_00, reversalOf: "v1-4" }, "Cancela ahorro"));
  movements.push(m({ kind: "reversal", date: "2026-11-09", amountMinor: 150_00, reversalOf: "v1-6" }, "Cancela pasajes"));
  return {
    accounts: [
      { id: "debit", name: "Débito", kind: "debit", archived: false },
      { id: "cash", name: "Efectivo", kind: "cash", archived: false },
      { id: "visa", name: "Visa", kind: "credit", archived: false, card: { cutoffDay: 15, paymentDays: 20, reserveEnvelopeId: "card" } },
    ],
    envelopes: [
      { id: "available", name: "Disponible", description: "", color: "#2f6bff", icon: "wallet", order: 0, archived: false },
      { id: "card", name: "Tarjeta", description: "", color: "#f03e6e", icon: "card", order: 1, archived: false },
      { id: "gas", name: "Gasolina", description: "", color: "#7f9fe6", icon: "banknote", order: 2, archived: false, budget: { amountMinor: 1000_00, period: "week" } },
      { id: "savings", name: "Ahorro", description: "", color: "#0e9f6e", icon: "piggy", order: 3, archived: false },
    ],
    movements,
    settings: {
      recurringIncome: [{ id: "payroll", label: "Nómina", weekday: 5, accountId: "debit" }],
      scheduled: [{ id: "rent", label: "Renta", amountMinor: 5000_00, variable: false, envelopeId: "available", accountId: "debit", frequency: "monthly", nextDate: "2026-12-01", subscription: false, remindDaysBefore: 3 }],
      weekStartsOn: 1,
      currency: "MXN",
    },
  };
}

describe("migración del libro de sobres", () => {
  const legacy = legacyBook();
  const migrated = migrateLegacy(legacy, AT);

  it("conserva el dinero real y la deuda exactamente", () => {
    const balances = computeBalances(migrated);
    expect(balances.accounts).toEqual({ debit: (10000 - 400 - 500 - 200) * 100, cash: (1500 + 500 - 300) * 100 });
    expect(balances.debt).toEqual({ visa: (400 + 3000 - 400) * 100 });
  });

  it("los sobres pasan a categorías; Disponible y la reserva no", () => {
    expect(migrated.categories.map((category) => category.id)).toEqual(["gas", "savings", "cat-otros"]);
    expect(migrated.categories[0]).toMatchObject({ name: "Gasolina", color: "#2f6bff", icon: "wallet", budget: { amountMinor: 1000_00, period: "week" } });
    expect(migrated.accounts.find((account) => account.id === "visa")?.card).toEqual({ cutoffDay: 15, paymentDays: 20, payFromAccountId: "debit" });
  });

  it("los gastos llevan su categoría; los de Disponible van a Otros; los repartos se van", () => {
    const byConcept = (concept: string) => migrated.movements.filter((movement) => movement.concept === concept);
    expect(byConcept("Gasolina")[0]).toMatchObject({ kind: "expense", categoryId: "gas", accountId: "visa" });
    expect(byConcept("Tele")[0]).toMatchObject({ categoryId: "cat-otros", installments: 3 });
    expect(byConcept("Súper").map((movement) => movement.splitId)).toEqual(["s1", "s1"]);
    expect(byConcept("Retiro")[0]).toMatchObject({ kind: "transfer" });
    expect(migrated.movements.some((movement) => (movement.kind as string) === "assignment")).toBe(false);
    expect(byConcept("Cancela ahorro")).toEqual([]);
    expect(byConcept("Cancela pasajes")[0]).toMatchObject({ kind: "reversal", reversalOf: "v1-6" });
    expect(migrated.movements.every((movement) => !("envelopeId" in movement) && !("reserveEnvelopeId" in movement))).toBe(true);
  });

  it("guarda lo que tenía cada sobre para volver a apartarlo", () => {
    const envelopes = legacyEnvelopeBalances(legacy);
    expect(envelopes.gas).toBe((1000 - 400 - 150 + 150 - 300 - 200) * 100);
    expect(envelopes.savings).toBe(0);
    expect(migrated.settings.migrationNotice).toEqual({ migratedAt: AT, envelopes: [{ name: "Gasolina", amountMinor: 100_00 }] });
  });

  it("ajustes: programados con categoría y semana de domingo a sábado", () => {
    expect(migrated.settings.scheduled[0]).toMatchObject({ id: "rent", categoryId: "cat-otros" });
    expect(migrated.settings.weekStartsOn).toBe(0);
    expect(migrated.settings.recurringIncome).toHaveLength(1);
  });

  it("el resultado pasa todas las reglas nuevas", () => {
    expect(checkContents(migrated)).toBeNull();
  });

  it("un respaldo de la versión de sobres se importa migrado", () => {
    const file = JSON.stringify({ app: "aurora-ledger", version: 1, exportedAt: AT, ...legacy });
    const result = parseBackup(file, AT);
    if ("message" in result) throw new Error(result.message);
    expect(result.contents.categories.map((category) => category.name)).toEqual(["Gasolina", "Ahorro", "Otros"]);
    // Y se puede volver a respaldar en el formato nuevo.
    const again = parseBackup(JSON.stringify(createBackup(result.contents, AT)), AT);
    expect("contents" in again).toBe(true);
  });

  it("sin débito, crea uno para pagar las tarjetas", () => {
    const noDebit = { ...legacy, accounts: legacy.accounts.filter((account) => account.id !== "debit"), movements: [] };
    const result = migrateLegacy(noDebit, AT);
    expect(result.accounts.find((account) => account.kind === "debit")).toMatchObject({ id: "debit-migrated" });
    expect(result.accounts.find((account) => account.id === "visa")?.card?.payFromAccountId).toBe("debit-migrated");
  });
});
