"use client";

import { useState } from "react";
import { Banknote, CalendarClock, CreditCard, Landmark, Plus } from "lucide-react";
import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { BUDGET_PERIOD_CURRENT } from "../../domain/budget";
import { installmentDraft, paymentDueSoon, type CardSummary } from "../../domain/cards";
import type { InstallmentPlan } from "../../domain/installments";
import { formatMinor } from "../../domain/money";
import { recordMovement } from "../../ledgerSlice";
import { selectAccounts, selectActiveEnvelopes, selectBalances, selectBudgets, selectCardSummaries, selectLedgerHealth, selectOverdrawnEnvelopes } from "../../selector";
import { AccountsSettings } from "../AccountsSettings";
import { dueText, formatDay } from "../format";
import { useCoverEnvelope, useLedgerActions } from "../shared/ledgerActions";

type Tab = "summary" | "manage";

/** Cuentas y tarjetas: dónde está el dinero, cuánto se debe, qué pagar y cuándo. */
export function AccountsPage() {
  const [tab, setTab] = useState<Tab>("summary");
  const { openRecord } = useLedgerActions();
  return (
    <Page>
      <PageHeader
        crumbs={["Dinero"]}
        title="Cuentas y tarjetas"
        description="Dónde está tu dinero, cuánto debes y cuándo pagar."
        actions={
          <>
            <Button variant="outline" className="hidden rounded-lg sm:inline-flex" onClick={() => openRecord({ kind: "cardPayment" })}>
              <CreditCard /> Pagar tarjeta
            </Button>
            <Button className="rounded-lg" onClick={() => openRecord()}>
              <Plus /> Registrar
            </Button>
          </>
        }
        tabs={
          <SegmentedControl
            label="Vistas de cuentas"
            value={tab}
            onChange={setTab}
            options={[
              { value: "summary", label: "Resumen" },
              { value: "manage", label: "Administrar" },
            ]}
          />
        }
      />
      {tab === "summary" ? <Summary /> : <Manage />}
    </Page>
  );
}

function Summary() {
  const today = useToday();
  const cards = useAppSelector((state) => selectCardSummaries(state, today));
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        {cards.length ? (
          cards.map((card) => <CardPanel key={card.account.id} card={card} />)
        ) : (
          <Card>
            <CardContent className="text-sm text-muted-foreground">No tienes tarjetas de crédito. Agrégalas en Administrar.</CardContent>
          </Card>
        )}
      </div>
      <div className="flex flex-col gap-4">
        <MoneyCard />
        <OverdrawnCard />
        <BudgetsCard />
      </div>
    </div>
  );
}

function Manage() {
  return (
    <Card className="max-w-2xl">
      <CardContent>
        <AccountsSettings />
      </CardContent>
    </Card>
  );
}

const row = "flex items-center gap-3 py-2.5";

function MoneyCard() {
  const today = useToday();
  const accounts = useAppSelector(selectAccounts);
  const balances = useAppSelector(selectBalances);
  const health = useAppSelector((state) => selectLedgerHealth(state, today));
  const money = accounts.filter((account) => !account.archived && account.kind !== "credit").sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "debit" ? -1 : 1));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tu dinero</CardTitle>
        <CardDescription>Débito y efectivo</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-divider text-sm">
          {money.map((account) => (
            <div key={account.id} className={row}>
              {account.kind === "cash" ? <Banknote className="size-4 text-muted-foreground" aria-hidden="true" /> : <Landmark className="size-4 text-muted-foreground" aria-hidden="true" />}
              <dt className="flex-1">{account.name}</dt>
              <dd className="font-medium tabular-nums">{formatMinor(balances.accounts[account.id] ?? 0)}</dd>
            </div>
          ))}
          <div className={row}>
            <dt className="flex-1 font-semibold">Total</dt>
            <dd className="font-semibold tabular-nums">{formatMinor(health.cash)}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function OverdrawnCard() {
  const overdrawn = useAppSelector(selectOverdrawnEnvelopes);
  const cover = useCoverEnvelope();
  if (!overdrawn.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sobres sobregirados</CardTitle>
        <CardDescription>Cúbrelos con dinero de otro sobre.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-divider text-sm">
          {overdrawn.map(({ envelope, balance }) => (
            <li key={envelope.id} className={row}>
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: envelope.color }} />
              <span className="flex-1">{envelope.name}</span>
              <span className="font-medium text-destructive tabular-nums">{formatMinor(balance)}</span>
              <Button size="sm" variant="outline" className="rounded-lg" onClick={() => cover(envelope.id, -balance)}>
                Cubrir
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function BudgetsCard() {
  const today = useToday();
  const envelopes = useAppSelector(selectActiveEnvelopes);
  const budgets = useAppSelector((state) => selectBudgets(state, today));
  const cover = useCoverEnvelope();
  const budgeted = envelopes.filter((envelope) => budgets[envelope.id]);
  if (!budgeted.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Metas de los sobres</CardTitle>
        <CardDescription>Lo gastado en el periodo contra la meta de cada sobre.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-4 text-sm">
          {budgeted.map((envelope) => {
            const budget = budgets[envelope.id];
            const over = budget.remainingMinor < 0;
            return (
              <li key={envelope.id} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: envelope.color }} />
                  <span className="flex-1 font-medium">{envelope.name}</span>
                  {budget.toFundMinor > 0 && (
                    <Button size="sm" variant="ghost" className="h-7 rounded-lg px-2 text-xs" onClick={() => cover(envelope.id, budget.toFundMinor, true)}>
                      Apartar {formatMinor(budget.toFundMinor)}
                    </Button>
                  )}
                </div>
                <Progress value={Math.min(100, (budget.spentMinor / budget.amountMinor) * 100)} className={cn("h-1.5", over && "[&>div]:bg-destructive")} />
                <p className={cn("text-xs tabular-nums", over ? "text-destructive" : "text-muted-foreground")}>
                  {formatMinor(budget.spentMinor)} de {formatMinor(budget.amountMinor)} {BUDGET_PERIOD_CURRENT[budget.period]}
                  {over && ` · te pasaste por ${formatMinor(-budget.remainingMinor)}`}
                </p>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

function CardPanel({ card }: { card: CardSummary }) {
  const { openRecord } = useLedgerActions();
  const { statement } = card;
  const plans = card.plans.filter((plan) => plan.next);
  const urgent = paymentDueSoon(statement);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="size-4 text-muted-foreground" aria-hidden="true" /> {card.account.name}
        </CardTitle>
        <CardDescription>
          Corte el {card.account.card.cutoffDay} · {card.account.card.paymentDays} días para pagar · próximo corte {formatDay(card.nextCutoff)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-background p-3">
            <p className="text-xs text-muted-foreground">Para no generar intereses</p>
            <p className="text-xl font-semibold tabular-nums">{formatMinor(statement.amount)}</p>
            <p className={cn("text-xs", urgent ? "font-medium text-warning" : "text-muted-foreground")}>
              {statement.amount > 0 ? `Corte ${formatDay(statement.cutoff)}, ${dueText(statement.due, statement.daysLeft)}` : "Al corriente"}
            </p>
          </div>
          <div className="rounded-xl bg-background p-3">
            <p className="text-xs text-muted-foreground">Deuda total</p>
            <p className="text-xl font-semibold tabular-nums">{formatMinor(card.debt)}</p>
            <p className="text-xs text-muted-foreground">Apartado: {formatMinor(card.reserve)}</p>
          </div>
          <div className="rounded-xl bg-background p-3">
            <p className="text-xs text-muted-foreground">Sin respaldo</p>
            <p className={cn("text-xl font-semibold tabular-nums", card.unbacked > 0 && "text-destructive")}>{formatMinor(card.unbacked)}</p>
            <p className="text-xs text-muted-foreground">{card.unbacked > 0 ? <Badge variant="destructive">Revisa</Badge> : "Todo respaldado"}</p>
          </div>
        </div>
        {plans.length > 0 && <InstallmentList plans={plans} />}
        <div className="flex justify-end">
          <Button variant="outline" className="rounded-lg" disabled={!card.debt} onClick={() => openRecord({ kind: "cardPayment", toAccountId: card.account.id })}>
            <CreditCard /> Pagar {card.account.name}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** Compras a meses de una tarjeta: avance y botón para apartar la mensualidad que toca. */
function InstallmentList({ plans }: { plans: readonly InstallmentPlan[] }) {
  const dispatch = useAppDispatch();
  const today = useToday();
  const [saving, setSaving] = useState<string | null>(null);

  const setAside = async (plan: InstallmentPlan) => {
    const draft = installmentDraft(plan, today);
    if (!draft) return;
    setSaving(plan.purchase.id);
    try {
      await dispatch(recordMovement(draft)).unwrap();
      toast.success(`Apartada la mensualidad ${plan.next?.number} de ${plan.months}: ${plan.purchase.concept}.`);
    } catch {
      // El middleware ya mostró el error (p. ej., no alcanza en el sobre).
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">
        <CalendarClock className="size-3.5" aria-hidden="true" /> Meses sin intereses
      </p>
      <ul className="divide-y divide-divider text-sm">
        {plans.map((plan) => (
          <li key={plan.purchase.id} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{plan.purchase.concept}</span>
              <span className={cn("block text-xs tabular-nums", plan.nextDue ? "font-medium text-warning" : "text-muted-foreground")}>
                {plan.setAside.length} de {plan.months} apartadas · falta {formatMinor(plan.remainingMinor)}
                {plan.next && ` · la ${plan.next.number}.ª se cobra el ${formatDay(plan.next.cutoff)}`}
              </span>
            </span>
            {plan.next && (
              <Button size="sm" variant={plan.nextDue ? "default" : "outline"} className="shrink-0 rounded-lg" disabled={saving !== null} onClick={() => void setAside(plan)}>
                Apartar {formatMinor(plan.next.amountMinor)}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
