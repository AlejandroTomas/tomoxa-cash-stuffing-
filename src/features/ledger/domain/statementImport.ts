import { differenceInCalendarDays } from "date-fns";
import { parseLocalDate, toLocalIsoDate } from "@/utils/localDate";
import { UNASSIGNED_ENVELOPE_ID } from "./envelopes";
import { normalizeConcept } from "./reports";
import type { AccountKind, Movement } from "./types";
import { CONCEPT_MAX, type MovementDraft } from "./validation";

/**
 * Importar un estado de cuenta en CSV (el que descarga la banca en línea):
 * leer el archivo, reconocer columnas, convertir cada renglón en un movimiento
 * y marcar los que ya están registrados. Todo en el dispositivo; al servidor
 * solo llegan los movimientos que el usuario revisó y eligió.
 */

/** Lee CSV con comillas, saltos de línea dentro de comillas y separador `,` `;` tabulador o `|`. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLines = clean.split(/\r?\n/).slice(0, 10).join("\n");
  const delimiter = [",", ";", "\t", "|"].map((candidate) => ({ candidate, count: firstLines.split(candidate).length })).sort((a, b) => b.count - a.count)[0].candidate;

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < clean.length; index++) {
    const char = clean[index];
    if (quoted) {
      if (char === '"' && clean[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.trim() === "") {
      quoted = true;
      field = "";
    } else if (char === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[index + 1] === "\n") index++;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);
  return rows;
}

/** Qué columna trae cada dato. Monto con signo (`amount`) o cargos y abonos por separado. */
export interface ColumnMapping {
  date: number;
  concept: number;
  amount?: number;
  charge?: number;
  credit?: number;
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const HEADER_WORDS = {
  date: ["fecha", "fecha operacion", "fecha de operacion", "dia", "date", "fecha movimiento"],
  concept: ["concepto", "descripcion", "detalle", "movimiento", "referencia", "description", "establecimiento", "comercio"],
  amount: ["monto", "importe", "cantidad", "amount", "valor", "total"],
  charge: ["cargo", "cargos", "retiro", "retiros", "debito", "egreso", "salida", "debe"],
  credit: ["abono", "abonos", "deposito", "depositos", "credito", "ingreso", "entrada", "haber"],
} as const;

function findColumn(header: readonly string[], words: readonly string[], taken: ReadonlySet<number>): number | undefined {
  const cells = header.map(plain);
  const exact = cells.findIndex((cell, index) => !taken.has(index) && words.includes(cell));
  if (exact >= 0) return exact;
  const partial = cells.findIndex((cell, index) => !taken.has(index) && words.some((word) => cell.includes(word)));
  return partial >= 0 ? partial : undefined;
}

/** Reconoce las columnas por su encabezado. `null` si no hay fecha, concepto y algún monto. */
export function guessMapping(header: readonly string[]): ColumnMapping | null {
  const taken = new Set<number>();
  const pick = (words: readonly string[]) => {
    const index = findColumn(header, words, taken);
    if (index !== undefined) taken.add(index);
    return index;
  };
  const date = pick(HEADER_WORDS.date);
  const charge = pick(HEADER_WORDS.charge);
  const credit = pick(HEADER_WORDS.credit);
  const amount = charge === undefined && credit === undefined ? pick(HEADER_WORDS.amount) : undefined;
  const concept = pick(HEADER_WORDS.concept);
  if (date === undefined || concept === undefined || (amount === undefined && charge === undefined && credit === undefined)) return null;
  return { date, concept, ...(amount !== undefined ? { amount } : {}), ...(charge !== undefined ? { charge } : {}), ...(credit !== undefined ? { credit } : {}) };
}

/** El renglón de encabezados: el primero (de los primeros 20) cuyas columnas se reconocen. */
export function findHeaderRow(rows: readonly string[][]): number {
  const index = rows.slice(0, 20).findIndex((row) => guessMapping(row) !== null);
  return Math.max(0, index);
}

const MONTHS: Record<string, number> = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
};

function validDate(year: number, month: number, day: number): string | null {
  const full = year < 100 ? 2000 + year : year;
  const date = new Date(full, month - 1, day);
  if (date.getFullYear() !== full || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return toLocalIsoDate(date);
}

/** "13/11/2026", "13-11-26", "2026-11-13", "13 nov 2026", "13/NOV/2026" → "2026-11-13". Día antes que mes. */
export function parseStatementDate(text: string): string | null {
  const value = plain(text).replace(/\./g, "").split(/[ t]\d{1,2}:\d{2}/)[0].trim();
  let match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value);
  if (match) return validDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/.exec(value);
  if (match) return validDate(Number(match[3]), Number(match[2]), Number(match[1]));
  match = /^(\d{1,2})[-/ ]([a-z]{3})[a-z]*[-/ ](?:de )?(\d{2}|\d{4})$/.exec(value.replace(/ de /g, " "));
  if (match && MONTHS[match[2]]) return validDate(Number(match[3]), MONTHS[match[2]], Number(match[1]));
  return null;
}

/**
 * "$1,234.56", "-1,234.56", "(1,234.56)", "1234.56-", "1.234,56" → centavos con
 * signo. `null` si está vacío o no es un número.
 */
export function parseStatementAmount(text: string): number | null {
  let value = text.replace(/[\s$]|mxn|MXN/g, "");
  if (!value) return null;
  let negative = false;
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }
  if (value.endsWith("-")) {
    negative = true;
    value = value.slice(0, -1);
  }
  if (value.startsWith("-")) {
    negative = !negative;
    value = value.slice(1);
  } else if (value.startsWith("+")) value = value.slice(1);
  // Coma decimal europea ("1.234,56" o "12,5"): el último separador con 1–2 dígitos después.
  if (/,\d{1,2}$/.test(value) && !/\.\d{1,2}$/.test(value)) value = value.replace(/\./g, "").replace(",", ".");
  else value = value.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [pesos, cents = ""] = value.split(".");
  const minor = Number(pesos) * 100 + Number(cents.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

export interface StatementRow {
  /** Renglón en el archivo (1 = primero), para señalar errores. */
  line: number;
  date: string;
  concept: string;
  amountMinor: number;
  /** out = cargo (gasto) · in = abono (ingreso o pago a la tarjeta). */
  direction: "out" | "in";
}

export interface ReadOptions {
  /** Con una sola columna de monto: los cargos vienen en negativo (lo común en débito). */
  chargesAreNegative: boolean;
}

/** Convierte los renglones (después del encabezado) en movimientos del estado de cuenta. */
export function readStatement(rows: readonly string[][], headerIndex: number, mapping: ColumnMapping, { chargesAreNegative }: ReadOptions): { rows: StatementRow[]; skipped: number } {
  const result: StatementRow[] = [];
  let skipped = 0;
  rows.slice(headerIndex + 1).forEach((row, offset) => {
    const date = parseStatementDate(row[mapping.date] ?? "");
    const concept = (row[mapping.concept] ?? "").replace(/\s+/g, " ").trim();
    let signed: number | null = null;
    if (mapping.amount !== undefined) {
      const amount = parseStatementAmount(row[mapping.amount] ?? "");
      signed = amount === null ? null : chargesAreNegative ? amount : -amount;
    } else {
      const charge = mapping.charge !== undefined ? parseStatementAmount(row[mapping.charge] ?? "") : null;
      const credit = mapping.credit !== undefined ? parseStatementAmount(row[mapping.credit] ?? "") : null;
      if (charge) signed = -Math.abs(charge);
      else if (credit) signed = Math.abs(credit);
    }
    if (!date || !concept || !signed) {
      skipped += 1;
      return;
    }
    result.push({ line: headerIndex + offset + 2, date, concept: concept.slice(0, CONCEPT_MAX), amountMinor: Math.abs(signed), direction: signed < 0 ? "out" : "in" });
  });
  return { rows: result, skipped };
}

/** ¿Ya está registrado? Mismo monto y cuenta, mismo sentido, a 3 días o menos. */
export function findDuplicate(row: StatementRow, accountId: string, movements: readonly Movement[], reversed: Readonly<Record<string, string>>): Movement | undefined {
  const kind = row.direction === "out" ? "expense" : "income";
  return movements.find(
    (movement) =>
      movement.kind === kind &&
      movement.accountId === accountId &&
      !reversed[movement.id] &&
      movement.amountMinor === row.amountMinor &&
      Math.abs(differenceInCalendarDays(parseLocalDate(movement.date), parseLocalDate(row.date))) <= 3,
  );
}

/** El sobre del gasto más reciente con el mismo concepto (para proponerlo). */
export function suggestEnvelope(concept: string, movements: readonly Movement[], activeEnvelopeIds: ReadonlySet<string>): string | undefined {
  const key = normalizeConcept(concept);
  if (!key) return undefined;
  for (let index = movements.length - 1; index >= 0; index--) {
    const movement = movements[index];
    if (movement.kind === "expense" && movement.envelopeId && activeEnvelopeIds.has(movement.envelopeId) && normalizeConcept(movement.concept) === key) return movement.envelopeId;
  }
  return undefined;
}

/** ¿Se puede importar ese renglón a esa cuenta? Un abono a una tarjeta es un pago: va por "Pagar tarjeta". */
export const importable = (row: StatementRow, kind: AccountKind) => row.direction === "out" || kind !== "credit";

/** El movimiento que registra un renglón elegido. */
export function statementDraft(row: StatementRow, accountId: string, envelopeId: string): MovementDraft {
  return row.direction === "out"
    ? { kind: "expense", date: row.date, concept: row.concept, amountMinor: row.amountMinor, accountId, envelopeId }
    : { kind: "income", date: row.date, concept: row.concept, amountMinor: row.amountMinor, accountId, envelopeId: UNASSIGNED_ENVELOPE_ID };
}
