"use client";

import { ArrowRight, Undo2 } from "lucide-react";
import { Amount } from "@/components/figures/Amount";
import { Button } from "@/components/ui/button";
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaFooter, CredenzaHeader, CredenzaTitle } from "@/components/ui/responsive-dialog";
import { selectMemberNames } from "@/features/auth/selector";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { cn } from "@/lib/utils";
import { parseLocalDate } from "@/utils/localDate";
import { formatMinor } from "../../domain/money";
import { BUDGET_PERIOD_LABELS, rangeLabel } from "../../domain/budget";
import { MOVEMENT_KIND_LABELS, movementDetails } from "../../domain/details";
import { balanceChanges, budgetChange, type BalanceChange, type BudgetChange } from "../../domain/impact";
import type { Account, Category, Movement, Stash } from "../../domain/types";
import { selectAccounts, selectBalances, selectCategories, selectLedgerSettings, selectMovements, selectStashes } from "../../selector";
import { MovementIcon, movementSign, movementTotal, showsPlus, type MovementNames } from "./MovementRow";
import { useCancelMovement } from "./useCancelMovement";
import { AccountBadge, CategoryBadge } from "./visuals";

const longDate = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/**
 * El detalle de un movimiento (hoja inferior en el teléfono): la cifra grande,
 * qué cambió (cuánto tenías antes, cuánto te quedó y cómo vas en el tope), de
 * dónde salió y a dónde fue, quién lo registró y, si aplica, cancelarlo.
 */
export function MovementDetailsSheet({ movementId, onOpenChange }: { movementId: string | null; onOpenChange: (open: boolean) => void }) {
  const movements = useAppSelector(selectMovements);
  const accounts = useAppSelector(selectAccounts);
  const categories = useAppSelector(selectCategories);
  const stashes = useAppSelector(selectStashes);
  const balances = useAppSelector(selectBalances);
  const members = useAppSelector(selectMemberNames);
  const { weekStartsOn } = useAppSelector(selectLedgerSettings);
  const confirmCancel = useCancelMovement();
  const movement = movements.find((candidate) => candidate.id === movementId) ?? null;
  const names: MovementNames = { accounts, categories, stashes, movements, members };

  return (
    <Credenza open={movement !== null} onOpenChange={onOpenChange}>
      <CredenzaContent className="sm:max-w-md">
        {movement && (
          <>
            <CredenzaHeader className="items-start gap-3 text-left">
              <div className="flex items-center gap-3">
                <MovementIcon movement={movement} names={names} size="lg" />
                <div className="min-w-0">
                  <CredenzaTitle className="text-lg leading-6">{movement.concept}</CredenzaTitle>
                  <CredenzaDescription className="text-sm first-letter:uppercase">{longDate.format(parseLocalDate(movement.date))}</CredenzaDescription>
                </div>
              </div>
              <Amount
                minor={movementTotal(movement, movements) * (movementSign(movement) || 1)}
                signed={showsPlus(movement)}
                size="lg"
                tone={balances.reversed[movement.id] ? "muted" : "default"}
                cents
                className={cn(balances.reversed[movement.id] && "line-through", movement.kind === "income" && !balances.reversed[movement.id] && "text-success")}
              />
            </CredenzaHeader>

            <MovementImpact
              changes={balanceChanges({ accounts, categories, stashes, movements }, movement)}
              budget={budgetChange({ accounts, categories, stashes, movements }, movement, balances.reversed, weekStartsOn)}
              cancelled={Boolean(balances.reversed[movement.id])}
              note={cardNote(movement, accounts, movementTotal(movement, movements))}
              accounts={accounts}
              categories={categories}
              stashes={stashes}
            />

            <dl className="flex flex-col rounded-xl bg-fill px-4">
              {[
                { label: "Tipo", value: balances.reversed[movement.id] ? `${MOVEMENT_KIND_LABELS[movement.kind]} · cancelado` : MOVEMENT_KIND_LABELS[movement.kind] },
                ...movementDetails(movement, { accounts, categories, stashes, movements }),
                ...(movement.createdBy ? [{ label: "Registró", value: members[movement.createdBy] ?? movement.createdBy }] : []),
              ].map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 border-b border-divider py-3 last:border-0">
                  <dt className="shrink-0 text-sm text-muted-foreground">{row.label}</dt>
                  <dd className="text-right text-[0.9375rem] font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>

            {!balances.reversed[movement.id] && movement.kind !== "reversal" && (
              <CredenzaFooter>
                <Button
                  variant="outline"
                  className="w-full rounded-lg text-destructive hover:text-destructive sm:w-auto"
                  onClick={() => {
                    onOpenChange(false);
                    confirmCancel(movement);
                  }}
                >
                  <Undo2 /> Cancelar movimiento
                </Button>
              </CredenzaFooter>
            )}
          </>
        )}
      </CredenzaContent>
    </Credenza>
  );
}

/** Un gasto con tarjeta: el efectivo no se toca; lo debido se reserva en el débito con que se paga. */
function cardNote(movement: Movement, accounts: readonly Account[], totalMinor: number): string | null {
  if (movement.kind !== "expense" || movement.splitId) return null;
  const card = accounts.find((account) => account.id === movement.accountId);
  if (card?.kind !== "credit") return null;
  const payFrom = accounts.find((account) => account.id === card.card?.payFromAccountId)?.name ?? "tu débito";
  if ((movement.installments ?? 1) > 1) return `Tu efectivo no se tocó. A meses: en ${payFrom} se reserva cada mensualidad cuando llega su corte.`;
  return `Tu efectivo no se tocó: en ${payFrom} se reservaron ${formatMinor(totalMinor)} para pagarla.`;
}

const WORDS: Record<BalanceChange["target"], { before: string; after: string; now: string }> = {
  account: { before: "Tenías", after: "Te quedó", now: "Hoy tienes" },
  debt: { before: "Debías", after: "Quedaste debiendo", now: "Hoy debes" },
  stash: { before: "Había apartado", after: "Quedó apartado", now: "Hoy hay apartado" },
};

/**
 * "Con este movimiento": por cada saldo que tocó, lo de antes → lo que quedó (la
 * cifra que importa) y cómo está hoy; si es un gasto con tope, cómo iba la
 * categoría en ese periodo y cuánto le tocó a este gasto.
 */
function MovementImpact({
  changes,
  budget,
  cancelled,
  note,
  accounts,
  categories,
  stashes,
}: {
  changes: readonly BalanceChange[];
  budget: BudgetChange | null;
  cancelled: boolean;
  /** Una línea más bajo los saldos (p. ej. que el efectivo no se tocó). */
  note?: string | null;
  accounts: readonly Account[];
  categories: readonly Category[];
  stashes: readonly Stash[];
}) {
  if (!changes.length && !budget) return null;
  const category = budget ? categories.find((candidate) => candidate.id === budget.categoryId) : undefined;
  return (
    <section aria-label="Con este movimiento" className="mb-2 flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Con este movimiento</h3>
      {cancelled && <p className="text-sm text-muted-foreground">Se canceló después: así quedó en su momento; hoy ya no cuenta.</p>}

      {changes.map((change) => {
        const account = accounts.find((candidate) => candidate.id === (change.target === "stash" ? change.accountId : change.id));
        const stash = change.target === "stash" ? stashes.find((candidate) => candidate.id === change.id) : undefined;
        const words = WORDS[change.target];
        const delta = change.afterMinor - change.beforeMinor;
        return (
          <div key={`${change.target}-${change.id}-${change.accountId ?? ""}`} className="rounded-xl border border-divider p-3">
            <div className="flex items-center gap-2">
              {account && <AccountBadge kind={account.kind} size="sm" />}
              <p className="min-w-0 flex-1 truncate text-sm font-medium">
                {stash ? `${stash.name} · ${account?.name ?? ""}` : account?.name}
                {change.target === "debt" && <span className="text-muted-foreground"> · deuda</span>}
              </p>
              <span className={cn("shrink-0 text-sm font-semibold tabular-nums", delta > 0 && change.target === "account" ? "text-success" : "text-foreground")}>
                {delta > 0 ? "+" : "−"}
                {formatMinor(Math.abs(delta))}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div>
                <p className="text-xs text-muted-foreground">{words.before}</p>
                <Amount minor={change.beforeMinor} size="sm" tone="muted" />
              </div>
              <ArrowRight className="mb-1 size-4 text-muted-foreground" aria-hidden="true" />
              <div className="text-right">
                <p className="text-xs text-muted-foreground">{words.after}</p>
                <Amount minor={change.afterMinor} size="sm" className="ml-auto [--cifra-size:1.6rem]" />
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {change.nowMinor === change.afterMinor ? "Es lo que hay hoy." : `${words.now} ${formatMinor(change.nowMinor)}.`}
            </p>
          </div>
        );
      })}

      {note && <p className="rounded-xl bg-fill px-3 py-2.5 text-sm">{note}</p>}
      {budget && category && <BudgetImpact budget={budget} category={category} />}
    </section>
  );
}

/** El tope de la categoría en ese periodo: lo que ya llevabas y lo que sumó este gasto. */
function BudgetImpact({ budget, category }: { budget: BudgetChange; category: Category }) {
  const scale = Math.max(budget.budgetMinor, budget.afterMinor);
  const left = budget.budgetMinor - budget.afterMinor;
  return (
    <div className="rounded-xl border border-divider p-3">
      <div className="flex items-center gap-2">
        <CategoryBadge color={category.color} icon={category.icon} size="sm" />
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          {category.name}
          <span className="text-muted-foreground">
            {" "}
            · {BUDGET_PERIOD_LABELS[budget.period]} del {rangeLabel(budget.range)}
          </span>
        </p>
      </div>
      <p className="mt-2 text-sm">
        Llevabas <strong className="whitespace-nowrap tabular-nums">{formatMinor(budget.beforeMinor)}</strong>; con este, <strong className="whitespace-nowrap tabular-nums">{formatMinor(budget.afterMinor)}</strong> de{" "}
        <span className="whitespace-nowrap tabular-nums">{formatMinor(budget.budgetMinor)}</span>.
      </p>
      {/* Lo de antes en gris; lo de este gasto en tinta (rojo si con él te pasaste). */}
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-fill-strong" role="img" aria-label={`${formatMinor(budget.afterMinor)} de ${formatMinor(budget.budgetMinor)}`}>
        <div className="h-full bg-foreground/30" style={{ width: `${(budget.beforeMinor / scale) * 100}%` }} />
        <div className={cn("h-full", left < 0 ? "bg-destructive" : "bg-foreground/80")} style={{ width: `${((budget.afterMinor - budget.beforeMinor) / scale) * 100}%` }} />
      </div>
      <p className={cn("mt-2 text-xs font-medium", left < 0 ? "text-destructive" : "text-muted-foreground")}>
        {left < 0 ? `Con este te pasaste ${formatMinor(-left)}.` : `Después de este te quedaban ${formatMinor(left)} del tope.`}
      </p>
    </div>
  );
}
