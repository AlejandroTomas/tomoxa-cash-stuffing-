"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeftRight, CalendarClock, CheckCircle2, ChevronRight, Inbox, Plus } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { Page, PageHeader } from "@/components/shell/Page";
import { StatTile } from "@/components/shell/StatTile";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { selectMemberNames, selectSessionUser } from "@/features/auth/selector";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { UNASSIGNED_ENVELOPE_ID } from "../../domain/envelopes";
import { formatMinor } from "../../domain/money";
import { lastMonths, monthlyTotals, monthOf, previousMonth } from "../../domain/reports";
import { occurrencesBetween } from "../../domain/schedules";
import {
  selectAccounts,
  selectActiveEnvelopes,
  selectBalances,
  selectBudgets,
  selectCardSummaries,
  selectEnvelopes,
  selectLedgerAlerts,
  selectLedgerHealth,
  selectLedgerLoaded,
  selectLedgerSettings,
  selectMovements,
} from "../../selector";
import { formatDay } from "../format";
import { MonthlyChart } from "../reports/MonthlyChart";
import { useLedgerActions } from "../shared/ledgerActions";
import { MovementRow, type MovementNames } from "../shared/MovementRow";

const TONE_DOT = { danger: "bg-destructive", warning: "bg-warning", info: "bg-info" } as const;

/** Inicio: cuánto dinero hay, qué está pendiente y cómo va el mes. */
export function OverviewPage() {
  const today = useToday();
  const { openRecord, openMove } = useLedgerActions();
  const loaded = useAppSelector(selectLedgerLoaded);
  const user = useAppSelector(selectSessionUser);
  const members = useAppSelector(selectMemberNames);
  const accounts = useAppSelector(selectAccounts);
  const envelopes = useAppSelector(selectEnvelopes);
  const active = useAppSelector(selectActiveEnvelopes);
  const movements = useAppSelector(selectMovements);
  const balances = useAppSelector(selectBalances);
  const settings = useAppSelector(selectLedgerSettings);
  const health = useAppSelector((state) => selectLedgerHealth(state, today));
  const cards = useAppSelector((state) => selectCardSummaries(state, today));
  const alerts = useAppSelector((state) => selectLedgerAlerts(state, today));
  const budgets = useAppSelector((state) => selectBudgets(state, today));

  const months = useMemo(() => monthlyTotals(movements, balances.reversed, lastMonths(today, 6)), [movements, balances.reversed, today]);
  const current = months[months.length - 1];
  const before = months.find((month) => month.month === previousMonth(monthOf(today)));
  const debt = cards.reduce((sum, card) => sum + card.debt, 0);
  const unassigned = balances.envelopes[UNASSIGNED_ENVELOPE_ID] ?? 0;
  const names: MovementNames = { accounts, envelopes, movements, members };
  const recent = useMemo(
    () => [...movements].filter((movement) => movement.kind !== "reversal" && !(movement.splitId && movements.find((other) => other.splitId === movement.splitId)?.id !== movement.id)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 7),
    [movements],
  );
  const upcoming = useMemo(() => {
    const until = new Date();
    until.setDate(until.getDate() + 21);
    const end = `${until.getFullYear()}-${String(until.getMonth() + 1).padStart(2, "0")}-${String(until.getDate()).padStart(2, "0")}`;
    const items = settings.scheduled.flatMap((schedule) => occurrencesBetween(schedule, "0000-01-01", end, 3).slice(0, 1).map((date) => ({ id: schedule.id, label: schedule.label, date, amountMinor: schedule.amountMinor, variable: schedule.variable, card: false })));
    const due = cards.filter((card) => card.statement.amount > 0 && card.statement.due <= end).map((card) => ({ id: `card:${card.account.id}`, label: `Pago ${card.account.name}`, date: card.statement.due, amountMinor: card.statement.amount, variable: false, card: true }));
    return [...items, ...due].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [settings.scheduled, cards]);
  const budgeted = active.filter((envelope) => budgets[envelope.id]);

  return (
    <Page>
      <PageHeader
        title={user ? `Hola, ${user.name}` : "Resumen"}
        description="Así va tu dinero hoy."
        actions={
          <>
            <Button variant="outline" className="hidden rounded-lg sm:inline-flex" onClick={() => openMove()}>
              <ArrowLeftRight /> Mover dinero
            </Button>
            <Button className="rounded-lg" onClick={() => openRecord()}>
              <Plus /> Registrar
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatTile primary label="Tu dinero" value={formatMinor(health.cash)} hint="Débito + efectivo" className="col-span-2 lg:col-span-1" />
        <StatTile label="Sin repartir" value={formatMinor(unassigned)} hint={unassigned > 0 ? "Repártelo en sobres" : "Todo tiene destino"} tone={unassigned < 0 ? "danger" : "default"} />
        <StatTile
          label="Gastado este mes"
          value={formatMinor(current?.expenseMinor ?? 0)}
          change={before && before.expenseMinor ? { ratio: ((current?.expenseMinor ?? 0) - before.expenseMinor) / before.expenseMinor, upIsGood: false } : null}
          hint="vs. mes anterior"
        />
        <StatTile label="Deuda de tarjetas" value={formatMinor(debt)} hint={health.unbackedDebt > 0 ? `${formatMinor(health.unbackedDebt)} sin respaldo` : "Respaldada"} tone={health.unbackedDebt > 0 ? "danger" : "default"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Por atender</CardTitle>
            <CardDescription>Pagos, sobregiros y programados que piden algo de ti.</CardDescription>
          </CardHeader>
          <CardContent>
            {alerts.length === 0 ? (
              <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <CheckCircle2 className="size-4 text-success" aria-hidden="true" /> {loaded ? "Todo al día." : "Cargando…"}
              </p>
            ) : (
              <ul className="divide-y divide-divider">
                {alerts.slice(0, 6).map((alert) => (
                  <li key={alert.id}>
                    <Link href={alert.href} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 outline-none hover:bg-fill focus-visible:bg-fill">
                      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", TONE_DOT[alert.tone])} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{alert.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{alert.detail}</span>
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Próximos pagos</CardTitle>
            <CardDescription>Las siguientes 3 semanas</CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs">
                <Link href="/programados">Ver todos</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">Nada programado.</p>
            ) : (
              <ul className="divide-y divide-divider text-sm">
                {upcoming.map((item) => (
                  <li key={`${item.id}:${item.date}`} className="flex items-center gap-3 py-2.5">
                    <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.label}</span>
                      <span className={cn("block text-xs", item.date <= today ? "font-medium text-warning" : "text-muted-foreground")}>{item.date <= today ? (item.card ? (item.date < today ? "Vencido" : "Vence hoy") : "Por confirmar") : formatDay(item.date)}</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {item.variable && "≈ "}
                      {formatMinor(item.amountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Ingresos y gastos</CardTitle>
            <CardDescription>Últimos 6 meses</CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs">
                <Link href="/reportes">Reportes</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <MonthlyChart months={months} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Metas de los sobres</CardTitle>
            <CardDescription>Gastado contra la meta de este periodo</CardDescription>
          </CardHeader>
          <CardContent>
            {budgeted.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">Ponle una meta a un sobre desde Sobres → Editar sobre.</p>
            ) : (
              <ul className="flex flex-col gap-3.5">
                {budgeted.map((envelope) => {
                  const budget = budgets[envelope.id];
                  const ratio = budget.spentMinor / budget.amountMinor;
                  return (
                    <li key={envelope.id} className="space-y-1">
                      <div className="flex items-center gap-2 text-sm">
                        <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: envelope.color }} />
                        <span className="flex-1 font-medium">{envelope.name}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatMinor(budget.spentMinor)} / {formatMinor(budget.amountMinor)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-fill">
                        <div className={cn("h-full rounded-full", ratio > 1 ? "bg-destructive" : "bg-foreground/70")} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos recientes</CardTitle>
          <CardAction>
            <Button asChild variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs">
              <Link href="/movimientos">Ver todos</Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <EmptyState icon={Inbox} title="Aún no hay movimientos" text="Registra tu primer ingreso en Disponible y repártelo en sobres." action={<Button onClick={() => openRecord({ kind: "income" })}>Registrar ingreso</Button>} />
          ) : (
            <div className="divide-y divide-divider">
              {recent.map((movement) => (
                <MovementRow key={movement.id} movement={movement} names={names} cancelled={Boolean(balances.reversed[movement.id])} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </Page>
  );
}
