"use client";

import { createContext, useContext } from "react";
import type { RecordDefaults } from "../RecordMovementDialog";

/**
 * Acciones globales del libro que cualquier pantalla puede pedir sin montar su
 * propio diálogo: registrar un movimiento (gasto, ingreso, retiro, pago de
 * tarjeta o apartado) y ver el detalle de uno (para cancelarlo). Las implementa el espacio de trabajo (`features/workspace`).
 */
export interface LedgerActions {
  openRecord: (defaults?: RecordDefaults) => void;
  openMovement: (movementId: string) => void;
}

export const LedgerActionsContext = createContext<LedgerActions | null>(null);

export function useLedgerActions(): LedgerActions {
  const actions = useContext(LedgerActionsContext);
  if (!actions) throw new Error("useLedgerActions va dentro del espacio de trabajo (LedgerActionsContext).");
  return actions;
}
