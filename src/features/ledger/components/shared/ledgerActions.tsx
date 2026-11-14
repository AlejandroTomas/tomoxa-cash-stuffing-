"use client";

import { createContext, useContext } from "react";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { proposeCoverSource } from "../../domain/envelopes";
import { selectActiveEnvelopes, selectBalances } from "../../selector";
import type { RecordDefaults } from "../RecordMovementDialog";

/** Mover dinero entre sobres con origen, destino y monto propuestos (cubrir un sobregiro, apartar un presupuesto). */
export interface MoveProposal {
  from?: string;
  to?: string;
  amountMinor?: number;
}

/**
 * Acciones globales del libro que cualquier pantalla puede pedir sin montar su
 * propio diálogo: registrar un movimiento y mover dinero entre sobres. Las
 * implementa el espacio de trabajo (`features/workspace`).
 */
export interface LedgerActions {
  openRecord: (defaults?: RecordDefaults) => void;
  openMove: (proposal?: MoveProposal) => void;
}

export const LedgerActionsContext = createContext<LedgerActions | null>(null);

export function useLedgerActions(): LedgerActions {
  const actions = useContext(LedgerActionsContext);
  if (!actions) throw new Error("useLedgerActions va dentro del espacio de trabajo (LedgerActionsContext).");
  return actions;
}

/** Cubrir un sobre (sobregirado o con presupuesto por apartar): propone el origen y abre "Mover dinero". */
export function useCoverEnvelope() {
  const { openMove } = useLedgerActions();
  const envelopes = useAppSelector(selectActiveEnvelopes);
  const balances = useAppSelector(selectBalances);
  return (to: string, amountMinor: number, preferAvailable = false) => openMove({ from: proposeCoverSource(envelopes, balances.envelopes, to, amountMinor, preferAvailable), to, amountMinor });
}
