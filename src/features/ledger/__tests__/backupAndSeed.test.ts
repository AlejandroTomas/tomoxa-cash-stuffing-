import { backupFileName, checkContents, createBackup, parseBackup } from "../domain/backup";
import { accountPositions, computeBalances } from "../domain/balances";
import { DEFAULT_SETTINGS, SEED_ACCOUNTS, SEED_CATEGORIES, SEED_DRAFTS, SEED_STASHES, seedMovements, startingData } from "../domain/seed";
import type { LedgerSnapshot } from "../domain/types";
import { checkMovement } from "../domain/validation";

const AT = "2026-12-06T10:00:00.000Z";
const sample = startingData("sample");

describe("datos de ejemplo", () => {
  it("cada movimiento es válido en su momento y cada cuenta cuadra (libre + apartado + tarjetas = saldo)", () => {
    const movements = seedMovements();
    let book: LedgerSnapshot = { accounts: SEED_ACCOUNTS, categories: SEED_CATEGORIES, stashes: SEED_STASHES, movements: [] };
    movements.forEach((movement, index) => {
      expect({ index, concept: movement.concept, issue: checkMovement(SEED_DRAFTS[index], book) }).toEqual({ index, concept: movement.concept, issue: null });
      book = { ...book, movements: [...book.movements, movement] };
      for (const position of accountPositions(SEED_ACCOUNTS, computeBalances(book))) {
        expect(position.freeMinor + position.stashedMinor + position.forCardsMinor).toBe(position.balanceMinor);
      }
    });
  });

  it("termina sano: efectivo y débito con dinero libre, apartados en las dos cuentas", () => {
    const balances = computeBalances(sample);
    expect(balances.accounts.cash).toBe((1500 + 1000 + 800 - 150 - 180 - 120 - 350 - 90) * 100);
    expect(balances.stashes["stash-ahorro"]).toEqual({ debit: 2800_00 });
    expect(balances.stashes["stash-emergencias"]).toEqual({ cash: 500_00 });
    for (const position of accountPositions(SEED_ACCOUNTS, balances)) expect(position.freeMinor).toBeGreaterThan(0);
  });

  it("de cero: efectivo, débito, categorías y Ahorros, sin movimientos", () => {
    const empty = startingData("empty");
    expect(empty.accounts.map((account) => account.kind)).toEqual(["cash", "debit"]);
    expect(empty.categories.length).toBeGreaterThan(3);
    expect(empty.movements).toEqual([]);
    expect(empty.settings.weekStartsOn).toBe(0);
    expect(checkContents(empty)).toBeNull();
  });
});

describe("respaldo", () => {
  it("ida y vuelta", () => {
    const text = JSON.stringify(createBackup(sample, AT));
    const result = parseBackup(text, AT);
    if ("message" in result) throw new Error(result.message);
    expect(result.contents.movements.map((movement) => movement.id)).toEqual(sample.movements.map((movement) => movement.id));
    expect(result.contents.settings).toEqual(DEFAULT_SETTINGS);
    expect(backupFileName("2026-12-06")).toBe("ahorroxa-respaldo-2026-12-06.json");
  });

  it("rechaza lo que no es respaldo, lo dañado y lo que no cuadra", () => {
    expect(parseBackup("{", AT)).toEqual({ message: "Ese archivo no es un respaldo de Ahorroxa." });
    expect(parseBackup(JSON.stringify({ app: "otra" }), AT)).toEqual({ message: "Ese archivo no es un respaldo de Ahorroxa." });
    expect(parseBackup(JSON.stringify({ app: "ahorroxa", version: 2 }), AT)).toEqual({ message: "El respaldo está dañado o es de una versión que no se reconoce." });
    const broken = createBackup({ ...sample, movements: [{ ...sample.movements[0], amountMinor: -5 }] }, AT);
    expect(parseBackup(JSON.stringify(broken), AT)).toMatchObject({ message: expect.stringContaining("no cuadra") });
    const repeated = createBackup({ ...sample, movements: [sample.movements[0], sample.movements[0]] }, AT);
    expect(parseBackup(JSON.stringify(repeated), AT)).toEqual({ message: "El respaldo tiene registros repetidos." });
  });
});
