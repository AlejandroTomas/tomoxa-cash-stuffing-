"use client";

import type { BudgetPeriod } from "@/features/ledger/domain/types";
import { BUDGET_PERIODS } from "@/features/ledger/domain/budget";
import { useLocalPreference } from "@/hooks/useLocalPreference";

/** Cómo se ve la sección Sobres: lista (por defecto) o el organizador 3D (opcional). */
export type EnvelopesView = "list" | "3d";
const VIEWS: readonly EnvelopesView[] = ["list", "3d"];

/** Vista elegida por quien mira. En el servidor es "list": la escena 3D solo se carga si se elige. */
export function useEnvelopesView() {
  const [view, setView] = useLocalPreference("ahorroxa.envelopes-view", VIEWS, "list");
  return { view, setView };
}

/** Periodo con el que se lee la cuenta de cada sobre (semana por defecto). */
export function useEnvelopesPeriod() {
  const [period, setPeriod] = useLocalPreference<BudgetPeriod>("ahorroxa.envelopes-period", BUDGET_PERIODS, "week");
  return { period, setPeriod };
}
