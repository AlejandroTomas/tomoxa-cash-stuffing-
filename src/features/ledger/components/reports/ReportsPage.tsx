"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { StatTile } from "@/components/shell/StatTile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { selectMemberNames } from "@/features/auth/selector";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { parseLocalDate, toLocalIsoDate } from "@/utils/localDate";
import { formatMinor } from "../../domain/money";
import {
  compareMonths,
  dailySpending,
  lastMonths,
  monthlyTotals,
  monthLabel,
  monthOf,
  monthRange,
  previousMonth,
  SMALL_EXPENSE_MAX_MINOR,
  smallExpenses,
  spendingByAuthor,
  spendingByEnvelope,
} from "../../domain/reports";
import { occurrencesBetween } from "../../domain/schedules";
import { selectAccounts, selectBalances, selectEnvelopes, selectLedgerSettings, selectMovements } from "../../selector";
import { MovementRow, type MovementNames } from "../shared/MovementRow";
import { MonthlyChart } from "./MonthlyChart";

type Tab = "month" | "envelopes" | "calendar" | "small";

const percent = new Intl.NumberFormat("es-MX", { style: "percent", maximumFractionDigits: 0 });
const nextMonth = (month: string) => {
  const date = parseLocalDate(`${month}-01`);
  return toLocalIsoDate(new Date(date.getFullYear(), date.getMonth() + 1, 1)).slice(0, 7);
};

/** En qué se va el dinero: el mes, cada sobre, cada día y los gastos hormiga. */
export function ReportsPage() {
  const today = useToday();
  const [tab, setTab] = useState<Tab>("month");
  const [month, setMonth] = useState(() => monthOf(today));
  const movements = useAppSelector(selectMovements);
  const balances = useAppSelector(selectBalances);
  const envelopes = useAppSelector(selectEnvelopes);
  const accounts = useAppSelector(selectAccounts);
  const settings = useAppSelector(selectLedgerSettings);
  const members = useAppSelector(selectMemberNames);
  const { start, end } = monthRange(month);
  const reversed = balances.reversed;

  const year = useMemo(() => monthlyTotals(movements, reversed, lastMonths(`${month}-01`, 12)), [movements, reversed, month]);
  const current = year[year.length - 1];
  const before = year[year.length - 2];
  const byEnvelope = useMemo(() => spendingByEnvelope(movements, reversed, start, end), [movements, reversed, start, end]);
  const comparison = useMemo(() => compareMonths(movements, reversed, month), [movements, reversed, month]);
  const ants = useMemo(() => smallExpenses(movements, reversed, start, end), [movements, reversed, start, end]);
  const byAuthor = useMemo(() => spendingByAuthor(movements, reversed, start, end), [movements, reversed, start, end]);
  const envelopeName = (id: string) => envelopes.find((envelope) => envelope.id === id)?.name ?? "Sobre";
  const envelopeColor = (id: string) => envelopes.find((envelope) => envelope.id === id)?.color ?? "var(--muted-foreground)";
  const maxEnvelope = byEnvelope[0]?.amountMinor ?? 1;
  const change = (now: number, then?: number) => (then ? (now - then) / then : null);

  return (
    <Page>
      <PageHeader
        crumbs={["Análisis"]}
        title="Reportes"
        description={`Tus números de ${monthLabel(month)}.`}
        actions={
          <>
            <div className="flex items-center rounded-lg bg-fill">
              <Button variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Mes anterior" onClick={() => setMonth(previousMonth(month))}>
                <ChevronLeft />
              </Button>
              <span className="min-w-28 text-center text-sm font-medium">{monthLabel(month, true)}</span>
              <Button variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Mes siguiente" disabled={month >= monthOf(today)} onClick={() => setMonth(nextMonth(month))}>
                <ChevronRight />
              </Button>
            </div>
            <Button variant="outline" className="hidden rounded-lg sm:inline-flex" onClick={() => window.print()}>
              <Printer /> Imprimir / PDF
            </Button>
          </>
        }
        tabs={
          <SegmentedControl
            label="Vistas de reportes"
            value={tab}
            onChange={setTab}
            options={[
              { value: "month", label: "Mes" },
              { value: "envelopes", label: "Por sobre" },
              { value: "calendar", label: "Calendario" },
              { value: "small", label: "Gastos hormiga" },
            ]}
          />
        }
      />

      {tab === "month" && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatTile label="Ingresos" value={formatMinor(current?.incomeMinor ?? 0)} change={before ? (change(current.incomeMinor, before.incomeMinor) === null ? null : { ratio: change(current.incomeMinor, before.incomeMinor) ?? 0, upIsGood: true }) : null} hint="vs. mes anterior" />
            <StatTile label="Gastos" value={formatMinor(current?.expenseMinor ?? 0)} change={before ? (change(current.expenseMinor, before.expenseMinor) === null ? null : { ratio: change(current.expenseMinor, before.expenseMinor) ?? 0, upIsGood: false }) : null} hint="vs. mes anterior" />
            <StatTile label="Te quedó" value={formatMinor(current?.netMinor ?? 0)} tone={(current?.netMinor ?? 0) < 0 ? "danger" : "success"} hint={current?.incomeMinor ? `${percent.format(Math.max(0, current.netMinor) / current.incomeMinor)} de tus ingresos` : undefined} />
            <StatTile label="Gastos hormiga" value={formatMinor(ants.totalMinor)} hint={`${ants.count} compras · ${percent.format(ants.share)} del gasto`} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Ingresos y gastos</CardTitle>
                <CardDescription>12 meses hasta {monthLabel(month)}</CardDescription>
              </CardHeader>
              <CardContent>
                <MonthlyChart months={year} className="aspect-auto h-64 w-full" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>¿En qué se fue?</CardTitle>
                <CardDescription>Gasto por sobre</CardDescription>
              </CardHeader>
              <CardContent>
                {byEnvelope.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin gastos este mes.</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {byEnvelope.map((row) => (
                      <li key={row.envelopeId} className="space-y-1">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="flex-1 truncate font-medium">{envelopeName(row.envelopeId)}</span>
                          <span className="tabular-nums">{formatMinor(row.amountMinor)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-fill">
                          <div className="h-full rounded-full" style={{ width: `${(row.amountMinor / maxEnvelope) * 100}%`, backgroundColor: envelopeColor(row.envelopeId) }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {Object.keys(byAuthor).length > 1 && (
                  <div className="mt-5 border-t border-divider pt-4">
                    <p className="mb-2 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">Por quién registró</p>
                    <ul className="divide-y divide-divider text-sm">
                      {Object.entries(byAuthor)
                        .sort((a, b) => b[1] - a[1])
                        .map(([author, total]) => (
                          <li key={author} className="flex justify-between py-1.5">
                            <span>{author ? (members[author] ?? author) : "Antes de compartir"}</span>
                            <span className="tabular-nums">{formatMinor(total)}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {tab === "envelopes" && (
        <Card className="gap-0 py-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-3 pl-5 font-normal">Sobre</th>
                  <th className="py-3 pr-4 text-right font-normal">{monthLabel(previousMonth(month), true)}</th>
                  <th className="py-3 pr-4 text-right font-normal">{monthLabel(month, true)}</th>
                  <th className="py-3 pr-5 text-right font-normal">Cambio</th>
                </tr>
              </thead>
              <tbody>
                {comparison.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">
                      Sin gastos en estos dos meses.
                    </td>
                  </tr>
                ) : (
                  comparison.map((row) => (
                    <tr key={row.envelopeId} className="border-t border-divider">
                      <td className="py-2.5 pl-5">
                        <span className="flex items-center gap-2 font-medium">
                          <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: envelopeColor(row.envelopeId) }} />
                          {envelopeName(row.envelopeId)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right text-muted-foreground tabular-nums">{formatMinor(row.previousMinor)}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold tabular-nums">{formatMinor(row.currentMinor)}</td>
                      <td className={cn("py-2.5 pr-5 text-right tabular-nums", row.changeRatio === null ? "text-muted-foreground" : row.changeRatio > 0 ? "text-destructive" : "text-success")}>
                        {row.changeRatio === null ? "Nuevo" : `${row.changeRatio > 0 ? "+" : "−"}${percent.format(Math.abs(row.changeRatio))}`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "calendar" && <CalendarView month={month} today={today} names={{ accounts, envelopes, movements, members }} reversed={reversed} weekStartsOn={settings.weekStartsOn} scheduled={settings.scheduled} />}

      {tab === "small" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex flex-col gap-3">
            <StatTile primary label="Gastos hormiga del mes" value={formatMinor(ants.totalMinor)} hint={`Compras de hasta ${formatMinor(SMALL_EXPENSE_MAX_MINOR)}`} />
            <StatTile label="Cuántas compras" value={String(ants.count)} hint={ants.count ? `En promedio ${formatMinor(Math.round(ants.totalMinor / ants.count))}` : undefined} />
            <StatTile label="Del gasto total" value={percent.format(ants.share)} progress={ants.share} />
          </div>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Lo que más suma</CardTitle>
              <CardDescription>Compras chicas que, juntas, pesan.</CardDescription>
            </CardHeader>
            <CardContent>
              {ants.top.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin gastos hormiga este mes.</p>
              ) : (
                <ul className="divide-y divide-divider text-sm">
                  {ants.top.map((item) => (
                    <li key={item.concept} className="flex items-center gap-3 py-2.5">
                      <span className="flex-1 truncate font-medium">{item.concept}</span>
                      <span className="text-xs text-muted-foreground">{item.count} veces</span>
                      <span className="w-28 text-right font-semibold tabular-nums">{formatMinor(item.totalMinor)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </Page>
  );
}

const WEEKDAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function CalendarView({
  month,
  today,
  names,
  reversed,
  weekStartsOn,
  scheduled,
}: {
  month: string;
  today: string;
  names: MovementNames;
  reversed: Readonly<Record<string, string>>;
  weekStartsOn: 0 | 1;
  scheduled: ReturnType<typeof selectLedgerSettings>["scheduled"];
}) {
  const { start, end } = monthRange(month);
  const [selected, setSelected] = useState<string | null>(null);
  const days = useMemo(() => dailySpending(names.movements, reversed, start, end), [names.movements, reversed, start, end]);
  const planned = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const schedule of scheduled) for (const date of occurrencesBetween(schedule, start, end)) (map[date] ??= []).push(schedule.label);
    return map;
  }, [scheduled, start, end]);
  const max = Math.max(1, ...Object.values(days).map((day) => day.amountMinor));
  const first = parseLocalDate(start);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const count = parseLocalDate(end).getDate();
  const cells = [...Array.from({ length: offset }, () => null), ...Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`)];
  const headers = Array.from({ length: 7 }, (_, index) => WEEKDAY_SHORT[(index + weekStartsOn) % 7]);
  const dayMovements = selected ? names.movements.filter((movement) => movement.date === selected && movement.kind !== "reversal").sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardContent>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
            {headers.map((header) => (
              <span key={header} className="py-1">
                {header}
              </span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((date, index) =>
              date ? (
                <button
                  key={date}
                  type="button"
                  onClick={() => setSelected(date)}
                  aria-pressed={selected === date}
                  aria-label={`${date}: ${days[date] ? formatMinor(days[date].amountMinor) : "sin gastos"}`}
                  className={cn(
                    "relative flex aspect-square flex-col items-start justify-between rounded-lg p-1.5 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-2",
                    selected === date ? "ring-2 ring-foreground" : "hover:ring-1 hover:ring-border",
                    date > today && "opacity-50",
                  )}
                  style={{ backgroundColor: days[date] ? `color-mix(in oklch, var(--chart-3) ${Math.round(12 + (days[date].amountMinor / max) * 50)}%, transparent)` : "var(--fill)" }}
                >
                  <span className={cn("text-xs font-medium", date === today && "rounded-full bg-foreground px-1.5 text-background")}>{Number(date.slice(8))}</span>
                  {days[date] && <span className="hidden text-[0.6875rem] font-semibold tabular-nums sm:block">{formatMinor(days[date].amountMinor).replace(/\.\d\d$/, "")}</span>}
                  {planned[date] && <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-info" />}
                </button>
              ) : (
                <span key={`empty-${index}`} />
              ),
            )}
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-info" /> Pago programado · el color más intenso es el día que más gastaste
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{selected ? new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" }).format(parseLocalDate(selected)) : "Elige un día"}</CardTitle>
          {selected && (
            <CardDescription>
              {days[selected] ? `${days[selected].count} gastos · ${formatMinor(days[selected].amountMinor)}` : "Sin gastos"}
              {planned[selected] && ` · programado: ${planned[selected].join(", ")}`}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {selected && dayMovements.length === 0 && <p className="text-sm text-muted-foreground">No hay movimientos ese día.</p>}
          <div className="divide-y divide-divider">
            {dayMovements.map((movement) => (
              <MovementRow key={movement.id} movement={movement} names={names} cancelled={Boolean(reversed[movement.id])} />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
