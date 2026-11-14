import { MOVEMENT_KIND_LABELS } from "./details";
import type { Account, Envelope, Movement } from "./types";

/**
 * Exportar movimientos a CSV (para Excel o Sheets). Con BOM para que Excel lea
 * los acentos y con montos en pesos con punto decimal.
 */

const escape = (value: string) => (/[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export interface ExportNames {
  accounts: readonly Account[];
  envelopes: readonly Envelope[];
  /** usuario → nombre visible. */
  users?: Readonly<Record<string, string>>;
}

export function movementsCsv(movements: readonly Movement[], reversed: Readonly<Record<string, string>>, { accounts, envelopes, users = {} }: ExportNames): string {
  const name = (id?: string) => (id ? (accounts.find((account) => account.id === id)?.name ?? envelopes.find((envelope) => envelope.id === id)?.name ?? "") : "");
  const header = ["Fecha", "Tipo", "Concepto", "Monto", "Cuenta", "Sobre", "Destino", "Meses", "Registró", "Estado"];
  const lines = [...movements]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((movement) =>
      [
        movement.date,
        MOVEMENT_KIND_LABELS[movement.kind],
        movement.concept,
        (movement.amountMinor / 100).toFixed(2),
        name(movement.accountId),
        name(movement.envelopeId),
        name(movement.toAccountId ?? movement.toEnvelopeId),
        movement.installments && movement.installments > 1 ? String(movement.installments) : "",
        movement.createdBy ? (users[movement.createdBy] ?? movement.createdBy) : "",
        movement.kind === "reversal" ? "Cancelación" : reversed[movement.id] ? "Cancelado" : "",
      ]
        .map(escape)
        .join(","),
    );
  return `﻿${[header.join(","), ...lines].join("\r\n")}\r\n`;
}

/** "ahorroxa-movimientos-2026-11-13.csv". */
export const movementsFileName = (date: string) => `ahorroxa-movimientos-${date}.csv`;
