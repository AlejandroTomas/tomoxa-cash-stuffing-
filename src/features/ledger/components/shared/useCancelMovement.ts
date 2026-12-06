"use client";

import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { showDialog } from "@/utils/dialogService";
import { formatMinor } from "../../domain/money";
import type { Movement } from "../../domain/types";
import { cancelMovement } from "../../ledgerSlice";
import { selectMovements } from "../../selector";
import { movementTotal } from "./MovementRow";

/** Pregunta y cancela un movimiento (con su inverso, fecha de hoy). El original queda en el historial. */
export function useCancelMovement(): (movement: Movement) => void {
  const dispatch = useAppDispatch();
  const today = useToday();
  const movements = useAppSelector(selectMovements);
  return (movement) =>
    showDialog({
      type: "question",
      title: "¿Cancelar este movimiento?",
      message: `${movement.concept} (${formatMinor(movementTotal(movement, movements))})${movement.splitId ? ", con todas sus formas de pago" : ""}. Se registra una cancelación con fecha de hoy y los saldos vuelven a como estaban; el original queda en el historial.`,
      confirmText: "Cancelar movimiento",
      cancelText: "No",
      onConfirm: () => {
        void dispatch(cancelMovement({ movementId: movement.id, date: today }))
          .unwrap()
          .then(() => toast.success(`Cancelado: ${movement.concept}.`))
          .catch(() => undefined);
      },
    });
}
