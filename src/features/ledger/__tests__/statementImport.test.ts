import { movementsCsv } from "../domain/exportCsv";
import { findDuplicate, findHeaderRow, guessMapping, importable, parseCsv, parseStatementAmount, parseStatementDate, readStatement, statementDraft, suggestCategory } from "../domain/statementImport";
import type { Movement } from "../domain/types";

describe("leer CSV", () => {
  it("separadores, comillas y saltos dentro de comillas", () => {
    expect(parseCsv('﻿Fecha;Concepto;Monto\n01/11/2026;"Pago ""luz""\nCFE";-450,50\n')).toEqual([
      ["Fecha", "Concepto", "Monto"],
      ["01/11/2026", 'Pago "luz"\nCFE', "-450,50"],
    ]);
    expect(parseCsv("a,b\r\n1,2\r\n\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("fechas en los formatos de los bancos", () => {
    expect(parseStatementDate("13/11/2026")).toBe("2026-11-13");
    expect(parseStatementDate("13-11-26")).toBe("2026-11-13");
    expect(parseStatementDate("2026-11-13")).toBe("2026-11-13");
    expect(parseStatementDate("13 nov 2026")).toBe("2026-11-13");
    expect(parseStatementDate("13/NOV/2026")).toBe("2026-11-13");
    expect(parseStatementDate("13 de noviembre de 2026")).toBe("2026-11-13");
    expect(parseStatementDate("31/02/2026")).toBeNull();
    expect(parseStatementDate("ayer")).toBeNull();
  });

  it("montos con signo, miles y paréntesis", () => {
    expect(parseStatementAmount("$1,234.56")).toBe(123456);
    expect(parseStatementAmount("-1,234.56")).toBe(-123456);
    expect(parseStatementAmount("(99.90)")).toBe(-9990);
    expect(parseStatementAmount("250.00-")).toBe(-25000);
    expect(parseStatementAmount("1.234,5")).toBe(123450);
    expect(parseStatementAmount("")).toBeNull();
    expect(parseStatementAmount("n/a")).toBeNull();
  });
});

describe("estado de cuenta → movimientos", () => {
  const bank = [
    ["BANCO EJEMPLO", "", "", ""],
    ["Cuenta", "1234", "", ""],
    ["Fecha de operación", "Descripción", "Cargo", "Abono"],
    ["10/11/2026", "OXXO 123", "45.00", ""],
    ["11/11/2026", "NOMINA", "", "4,200.00"],
    ["", "Saldo final", "", ""],
  ];

  it("encuentra el encabezado y las columnas", () => {
    const header = findHeaderRow(bank);
    expect(header).toBe(2);
    expect(guessMapping(bank[header])).toEqual({ date: 0, concept: 1, charge: 2, credit: 3 });
    expect(guessMapping(["Fecha", "Concepto", "Importe"])).toEqual({ date: 0, concept: 1, amount: 2 });
    expect(guessMapping(["a", "b"])).toBeNull();
  });

  it("convierte renglones y salta los que no son movimientos", () => {
    const { rows, skipped } = readStatement(bank, 2, { date: 0, concept: 1, charge: 2, credit: 3 }, { chargesAreNegative: true });
    expect(rows).toEqual([
      { line: 4, date: "2026-11-10", concept: "OXXO 123", amountMinor: 4500, direction: "out" },
      { line: 5, date: "2026-11-11", concept: "NOMINA", amountMinor: 420000, direction: "in" },
    ]);
    expect(skipped).toBe(1);
    const signed = readStatement([["Fecha", "Concepto", "Monto"], ["01/11/2026", "Compra", "300"]], 0, { date: 0, concept: 1, amount: 2 }, { chargesAreNegative: false });
    expect(signed.rows[0].direction).toBe("out");
  });

  const movements: Movement[] = [
    { id: "a", kind: "expense", date: "2026-11-08", createdAt: "x", amountMinor: 4500, concept: "Oxxo", accountId: "debit", categoryId: "week" },
    { id: "b", kind: "expense", date: "2026-10-01", createdAt: "y", amountMinor: 999, concept: "oxxo #9", accountId: "cash", categoryId: "cash" },
  ];

  it("marca duplicados y propone el sobre", () => {
    const row = { line: 4, date: "2026-11-10", concept: "OXXO 123", amountMinor: 4500, direction: "out" as const };
    expect(findDuplicate(row, "debit", movements, {})?.id).toBe("a");
    expect(findDuplicate(row, "debit", movements, { a: "r" })).toBeUndefined();
    expect(findDuplicate(row, "cash", movements, {})).toBeUndefined();
    expect(suggestCategory("OXXO 555", movements, new Set(["week", "cash"]))).toBe("cash");
    expect(suggestCategory("OXXO 555", movements, new Set(["week"]))).toBe("week");
  });

  it("un abono a la tarjeta no se importa; los demás se vuelven gasto o ingreso", () => {
    const income = { line: 5, date: "2026-11-11", concept: "NOMINA", amountMinor: 420000, direction: "in" as const };
    expect(importable(income, "credit")).toBe(false);
    expect(importable(income, "debit")).toBe(true);
    expect(statementDraft(income, "debit", "week")).toEqual({ kind: "income", date: income.date, concept: income.concept, amountMinor: income.amountMinor, accountId: "debit" });
    expect(statementDraft({ ...income, direction: "out" }, "debit", "week")).toMatchObject({ kind: "expense", categoryId: "week", accountId: "debit" });
  });
});

describe("exportar CSV", () => {
  it("con encabezado, nombres y estado", () => {
    const csv = movementsCsv(
      [
        { id: "a", kind: "expense", date: "2026-11-08", createdAt: "x", amountMinor: 4550, concept: 'Café, "rico"', accountId: "debit", categoryId: "week", createdBy: "alejandro" },
      ],
      { a: "r" },
      { accounts: [{ id: "debit", name: "BBVA", kind: "debit", archived: false }], categories: [{ id: "week", name: "Semana", color: "#000000", icon: "tag", order: 0, archived: false }], stashes: [], users: { alejandro: "Alejandro" } },
    );
    expect(csv.startsWith("﻿Fecha,Tipo,Concepto,Monto")).toBe(true);
    expect(csv).toContain('2026-11-08,Gasto,"Café, ""rico""",45.50,BBVA,Semana,,,,Alejandro,Cancelado');
  });
});
