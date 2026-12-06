import { MOVEMENT_KIND_LABELS } from "./details";
import type { Account, Category, Movement, Stash } from "./types";

/**
 * Exportar movimientos a CSV (para Excel o Sheets). Con BOM para que Excel lea
 * los acentos y con montos en pesos con punto decimal.
 */

const escape = (value: string) => (/[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export interface ExportNames {
  accounts: readonly Account[];
  categories: readonly Category[];
  stashes: readonly Stash[];
  /** usuario → nombre visible. */
  users?: Readonly<Record<string, string>>;
}

export function movementsCsv(movements: readonly Movement[], reversed: Readonly<Record<string, string>>, { accounts, categories, stashes, users = {} }: ExportNames): string {
  const account = (id?: string) => (id ? (accounts.find((candidate) => candidate.id === id)?.name ?? "") : "");
  const header = ["Fecha", "Tipo", "Concepto", "Monto", "Cuenta", "Categoría", "Destino", "Apartado", "Meses", "Registró", "Estado"];
  const lines = [...movements]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((movement) =>
      [
        movement.date,
        MOVEMENT_KIND_LABELS[movement.kind],
        movement.concept,
        (((movement.kind === "adjustment" && movement.direction === "down" ? -1 : 1) * movement.amountMinor) / 100).toFixed(2),
        account(movement.accountId),
        categories.find((category) => category.id === movement.categoryId)?.name ?? "",
        account(movement.toAccountId),
        stashes.find((stash) => stash.id === movement.stashId)?.name ?? "",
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
