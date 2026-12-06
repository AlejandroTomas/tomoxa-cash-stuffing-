"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, ChevronRight, Inbox, PiggyBank, Receipt, Scale, Sparkles, X } from "lucide-react";
import { Amount } from "@/components/figures/Amount";
import { EmptyState } from "@/components/shell/EmptyState";
import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { selectMemberNames, selectSessionUser } from "@/features/auth/selector";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { BUDGET_PERIOD_CURRENT, BUDGET_PERIOD_LABELS, rangeLabel } from "../../domain/budget";
import { formatMinor } from "../../domain/money";
import { occurrencesBetween } from "../../domain/schedules";
import type { BudgetPeriod } from "../../domain/types";
import { saveLedgerSettings } from "../../ledgerSlice";
import {
  selectAccounts,
  selectBalances,
  selectBudgetStatuses,
  selectCardSummaries,
  selectCategories,
  selectLedgerAlerts,
  selectLedgerLoaded,
  selectLedgerSettings,
  selectMoneyTotals,
  selectMovements,
  selectPeriodSummary,
  selectStashes,
} from "../../selector";
import { formatDay } from "../format";
import { BudgetBar, methodLine } from "../shared/budgetVisuals";
import { useLedgerActions } from "../shared/ledgerActions";
import { MovementRow, type MovementNames } from "../shared/MovementRow";
import { AccountBadge, CategoryBadge } from "../shared/visuals";

const TONE_DOT = { danger: "bg-destructive", warning: "bg-warning", info: "bg-info" } as const;
const PERIODS = [
  { value: "week", label: "Semana" },
  { value: "fortnight", label: "Quincena" },
  { value: "month", label: "Mes" },
] as const;

/** Inicio: lo gastado en la semana contra los topes, lo libre en efectivo y en débito, y lo pendiente. */
export function OverviewPage() {
  const today = useToday();
  const dispatch = useAppDispatch();
  const { openRecord, openMovement } = useLedgerActions();
  const [period, setPeriod] = useState<BudgetPeriod>("week");
  const loaded = useAppSelector(selectLedgerLoaded);
  const user = useAppSelector(selectSessionUser);
  const members = useAppSelector(selectMemberNames);
  const accounts = useAppSelector(selectAccounts);
  const categories = useAppSelector(selectCategories);
  const stashes = useAppSelector(selectStashes);
  const movements = useAppSelector(selectMovements);
  const balances = useAppSelector(selectBalances);
  const settings = useAppSelector(selectLedgerSettings);
  const totals = useAppSelector((state) => selectMoneyTotals(state, today));
  const cards = useAppSelector((state) => selectCardSummaries(state, today));
  const alerts = useAppSelector((state) => selectLedgerAlerts(state, today));
  const budgets = useAppSelector((state) => selectBudgetStatuses(state, today));
  const { current, previousToDate } = useAppSelector((state) => selectPeriodSummary(state, today, period));

  const names: MovementNames = { accounts, categories, stashes, movements, members };
  const inPeriod = useMemo(
    () =>
      movements
        .filter((movement) => movement.kind !== "reversal" && movement.date >= current.start && movement.date <= current.end && !(movement.splitId && movements.find((other) => other.splitId === movement.splitId)?.id !== movement.id))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [movements, current.start, current.end],
  );
  const upcoming = useMemo(() => {
    const until = new Date();
    until.setDate(until.getDate() + 21);
    const end = `${until.getFullYear()}-${String(until.getMonth() + 1).padStart(2, "0")}-${String(until.getDate()).padStart(2, "0")}`;
    const items = settings.scheduled.flatMap((schedule) => occurrencesBetween(schedule, "0000-01-01", end, 3).slice(0, 1).map((date) => ({ id: schedule.id, label: schedule.label, date, amountMinor: schedule.amountMinor, variable: schedule.variable, card: false })));
    const due = cards.filter((card) => card.statement.amount > 0 && card.statement.due <= end).map((card) => ({ id: `card:${card.account.id}`, label: `Pago ${card.account.name}`, date: card.statement.due, amountMinor: card.statement.amount, variable: false, card: true }));
    return [...items, ...due].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  }, [settings.scheduled, cards]);

  const ratio = current.budgetMinor ? current.spentMinor / current.budgetMinor : 0;
  const change = previousToDate.spentMinor && current.spentMinor ? (current.spentMinor - previousToDate.spentMinor) / previousToDate.spentMinor : null;
  const notice = settings.migrationNotice;
  const dismissNotice = () => void dispatch(saveLedgerSettings({ ...settings, migrationNotice: undefined }));
  const periodBudgets = budgets.filter((status) => status.budget.period === period);
  const otherBudgets = budgets.filter((status) => status.budget.period !== period);
  const unbudgeted = current.categories.filter((row) => row.budgetMinor === null && row.spentMinor > 0);

  return (
    <Page>
      <PageHeader
        title={user ? `Hola, ${user.name}` : "Mi semana"}
        description={`${BUDGET_PERIOD_LABELS[period].charAt(0).toUpperCase()}${BUDGET_PERIOD_LABELS[period].slice(1)} del ${rangeLabel(current)}`}
        actions={
          // En el teléfono está el botón de en medio de la barra inferior.
          <Button className="hidden rounded-lg lg:inline-flex" onClick={() => openRecord({ kind: "expense" })}>
            <Receipt /> Registrar gasto
          </Button>
        }
        tabs={<SegmentedControl label="Periodo" options={PERIODS} value={period} onChange={setPeriod} />}
      />

      {notice && (
        <div className="flex flex-col gap-3 rounded-2xl border border-primary/60 bg-primary/12 p-4 sm:flex-row sm:items-start">
          <Sparkles className="size-5 shrink-0 text-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1.5 text-sm">
            <p className="font-semibold">Ahorroxa cambió: tu dinero ahora se ve por cuenta</p>
            <p className="text-foreground/80">
              Tus sobres ahora son <strong>categorías</strong> con un tope (solo para medir), y tu efectivo y tu débito se cuentan por separado. Lo que pagas con tarjeta se reserva solo en tu débito. Tus saldos y tu historial
              no cambiaron.
            </p>
            {notice.envelopes.length > 0 && (
              <p className="text-foreground/80">
                Tus sobres tenían: {" "}
                {notice.envelopes
                  .slice(0, 6)
                  .map((envelope) => `${envelope.name} ${formatMinor(envelope.amountMinor)}`)
                  .join(" · ")}
                . Ese dinero ya está libre en tu efectivo y tu débito. Para empezar limpio, cuenta lo que tienes y cuadra.
              </p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button asChild size="sm" className="rounded-lg">
              <Link href="/dinero/cuadrar">
                <Scale /> Cuadrar mi dinero
              </Link>
            </Button>
            <Button size="sm" variant="ghost" className="rounded-lg" onClick={dismissNotice}>
              <X /> Entendido
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {/* La cifra principal: lo gastado en el periodo, en amarillo sobre tinta (se lee igual en claro y en oscuro). */}
        <section className="flex flex-col gap-3 rounded-2xl bg-ink-card p-5 text-ink-card-foreground shadow-float sm:col-span-2 lg:row-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-medium text-ink-card-muted">Gastaste {BUDGET_PERIOD_CURRENT[period]}</h2>
            {change !== null && (
              <span className={cn("text-xs font-medium tabular-nums", change > 0 ? "text-ink-card-warning" : "text-ink-card-success")}>
                {change > 0 ? "▲" : "▼"} {Math.abs(Math.round(change * 100))} % vs. {period === "week" ? "la semana pasada" : period === "month" ? "el mes pasado" : "la quincena pasada"} a estas alturas
              </span>
            )}
          </div>
          <Amount minor={current.spentMinor} size="xl" className="text-primary" />
          {current.budgetMinor > 0 ? (
            <div className="space-y-1.5">
              <BudgetBar ratio={ratio} onInk />
              <p className="text-sm text-ink-card-muted">
                {current.spentMinor > current.budgetMinor ? (
                  <span className="font-medium whitespace-nowrap text-ink-card-warning">Te pasaste {formatMinor(current.spentMinor - current.budgetMinor)}</span>
                ) : (
                  <>
                    Te quedan <span className="font-semibold whitespace-nowrap text-ink-card-foreground">{formatMinor(current.budgetMinor - current.spentMinor)}</span>
                  </>
                )}{" "}
                de tus topes <span className="whitespace-nowrap">({formatMinor(current.budgetMinor)})</span>
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-card-muted">
              Ponle topes a tus categorías para ver cuánto te queda.{" "}
              <Link href="/categorias" className="font-medium text-ink-card-foreground underline underline-offset-2">
                Categorías
              </Link>
            </p>
          )}
          <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-ink-card-foreground/12 pt-3">
            {(
              [
                ["Efectivo", current.byMethod.cash],
                ["Débito", current.byMethod.debit],
                ["Tarjeta", current.byMethod.credit],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-ink-card-muted">{label}</dt>
                <dd>
                  <Amount minor={value} size="sm" className="text-ink-card-foreground" />
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <MoneyCard
          kind="cash"
          title="Efectivo libre"
          freeMinor={totals.cash.freeMinor}
          lines={[
            ["En tu cartera", totals.cash.balanceMinor],
            ["Apartado", totals.cash.balanceMinor - totals.cash.freeMinor],
          ]}
        />
        <MoneyCard
          kind="debit"
          title="Débito libre"
          freeMinor={totals.debit.freeMinor}
          lines={[
            ["En el banco", totals.debit.balanceMinor],
            ["Para tarjetas", totals.debit.forCardsMinor],
            ["Apartado", totals.debit.balanceMinor - totals.debit.freeMinor - totals.debit.forCardsMinor],
          ]}
        />
        <Link href="/dinero" className="flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-card outline-none transition-shadow hover:shadow-float focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-5">
          <div className="flex items-center gap-2">
            <AccountBadge kind="credit" size="sm" />
            <h2 className="flex-1 text-sm font-medium text-muted-foreground">Debes en tarjetas</h2>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <Amount minor={totals.debtMinor} size="lg" />
          <p className="text-xs text-muted-foreground">{totals.debtMinor > 0 ? `${formatMinor(totals.debit.forCardsMinor)} ya reservados en tu débito` : "Sin deuda"}</p>
        </Link>
        <Link href="/dinero#apartados" className="flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-card outline-none transition-shadow hover:shadow-float focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-md bg-fill" aria-hidden="true">
              <PiggyBank className="size-3.5" />
            </span>
            <h2 className="flex-1 text-sm font-medium text-muted-foreground">Apartado</h2>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <Amount minor={totals.stashedMinor} size="lg" />
          <p className="text-xs text-muted-foreground">Ahorros y lo que guardas aparte</p>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Topes {BUDGET_PERIOD_CURRENT[period]}</CardTitle>
            <CardDescription>Todo lo que gastaste en cada categoría, con efectivo, débito o tarjeta.</CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs">
                <Link href="/categorias">Editar topes</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {periodBudgets.length === 0 && unbudgeted.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                Sin gastos ni topes {BUDGET_PERIOD_CURRENT[period]}. {otherBudgets.length > 0 && "Tus topes son de otro periodo: cámbialo arriba."}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-divider">
                {periodBudgets.map((status) => (
                  <li key={status.category.id} className="flex items-center gap-3 py-3">
                    <CategoryBadge color={status.category.color} icon={status.category.icon} />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{status.category.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          <Amount minor={status.spentMinor} size="sm" tone={status.remainingMinor < 0 ? "danger" : "default"} /> / {formatMinor(status.budget.amountMinor)}
                        </span>
                      </div>
                      <BudgetBar ratio={status.ratio} />
                      <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate">{methodLine(status.byMethod) || "Sin gastos"}</span>
                        <span className={cn("shrink-0 font-medium", status.remainingMinor < 0 ? "text-destructive" : "text-foreground/80")}>
                          {status.remainingMinor < 0 ? `Te pasaste ${formatMinor(-status.remainingMinor)}` : `Quedan ${formatMinor(status.remainingMinor)}`}
                        </span>
                      </p>
                    </div>
                  </li>
                ))}
                {unbudgeted.map((row) => (
                  <li key={row.category.id} className="flex items-center gap-3 py-3">
                    <CategoryBadge color={row.category.color} icon={row.category.icon} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{row.category.name}</span>
                        <Amount minor={row.spentMinor} size="sm" />
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {methodLine(row.byMethod)} · sin tope
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Por atender</CardTitle>
            </CardHeader>
            <CardContent>
              {alerts.length === 0 ? (
                <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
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
              <CardAction>
                <Button asChild variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs">
                  <Link href="/programados">Ver todos</Link>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              {upcoming.length === 0 ? (
                <p className="py-2 text-sm text-muted-foreground">Nada en las próximas 3 semanas.</p>
              ) : (
                <ul className="divide-y divide-divider text-sm">
                  {upcoming.map((item) => (
                    <li key={`${item.id}:${item.date}`} className="flex items-center gap-3 py-2.5">
                      <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{item.label}</span>
                        <span className={cn("block text-xs", item.date <= today ? "font-medium text-warning" : "text-muted-foreground")}>
                          {item.date <= today ? (item.card ? (item.date < today ? "Vencido" : "Vence hoy") : "Por confirmar") : formatDay(item.date)}
                        </span>
                      </span>
                      <span className="shrink-0">
                        {item.variable && <span className="text-xs text-muted-foreground">≈ </span>}
                        <Amount minor={item.amountMinor} size="sm" />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos {BUDGET_PERIOD_CURRENT[period]}</CardTitle>
          <CardDescription>
            {inPeriod.length} {inPeriod.length === 1 ? "movimiento" : "movimientos"} · entró {formatMinor(current.incomeMinor)}
          </CardDescription>
          <CardAction>
            <Button asChild variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs">
              <Link href="/movimientos">Ver todos</Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {inPeriod.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={movements.length ? `Nada ${BUDGET_PERIOD_CURRENT[period]}` : "Aún no hay movimientos"}
              text={movements.length ? "Lo que registres aparecerá aquí." : "Empieza registrando lo que tienes hoy en efectivo y en débito como ingreso."}
              action={<Button onClick={() => openRecord({ kind: movements.length ? "expense" : "income" })}>{movements.length ? "Registrar gasto" : "Registrar ingreso"}</Button>}
            />
          ) : (
            <div className="divide-y divide-divider">
              {inPeriod.slice(0, 12).map((movement) => (
                <MovementRow key={movement.id} movement={movement} names={names} cancelled={Boolean(balances.reversed[movement.id])} onSelect={() => openMovement(movement.id)} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </Page>
  );
}

/** Lo libre de efectivo o débito (la cifra grande) y de qué se compone. */
function MoneyCard({ kind, title, freeMinor, lines }: { kind: "cash" | "debit"; title: string; freeMinor: number; lines: readonly (readonly [string, number])[] }) {
  return (
    <Link href="/dinero" className="flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-card outline-none transition-shadow hover:shadow-float focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-5">
      <div className="flex items-center gap-2">
        <AccountBadge kind={kind} size="sm" />
        <h2 className="flex-1 text-sm font-medium text-muted-foreground">{title}</h2>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
      </div>
      <Amount minor={freeMinor} size="lg" tone={freeMinor < 0 ? "danger" : "marca"} />
      <dl className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
        {lines
          .filter(([, value]) => value !== 0)
          .map(([label, value]) => (
            <div key={label} className="flex gap-1">
              <dt>{label}</dt>
              <dd className="font-medium text-foreground/80 tabular-nums">{formatMinor(value)}</dd>
            </div>
          ))}
      </dl>
    </Link>
  );
}
