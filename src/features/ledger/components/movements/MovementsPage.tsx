"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, FileUp, Inbox, Plus, Search, Undo2, X } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { OverflowMenu } from "@/components/shell/OverflowMenu";
import { Page, PageHeader } from "@/components/shell/Page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "@/core/toast";
import { selectMemberNames } from "@/features/auth/selector";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { downloadText } from "@/utils/download";
import { showDialog } from "@/utils/dialogService";
import { movementsCsv, movementsFileName } from "../../domain/exportCsv";
import { splitParts } from "../../domain/details";
import { formatMinor } from "../../domain/money";
import { lastMonths, monthLabel, monthOf, normalizeConcept } from "../../domain/reports";
import type { Movement, MovementKind } from "../../domain/types";
import { cancelMovement } from "../../ledgerSlice";
import { selectAccounts, selectBalances, selectEnvelopes, selectMovements } from "../../selector";
import { formatDay, MOVEMENT_LABELS } from "../format";
import { useLedgerActions } from "../shared/ledgerActions";
import { movementRoute, movementTotal, MovementRow, type MovementNames } from "../shared/MovementRow";

const ALL = "all";
const PAGE = 60;

const KIND_FILTERS: { value: MovementKind | typeof ALL; label: string }[] = [
  { value: ALL, label: "Todos" },
  { value: "expense", label: "Gastos" },
  { value: "income", label: "Ingresos" },
  { value: "assignment", label: "Entre sobres" },
  { value: "cardPayment", label: "Pagos de tarjeta" },
  { value: "accountTransfer", label: "Depósitos/retiros" },
];

interface Filters {
  text: string;
  kind: string;
  envelope: string;
  account: string;
  month: string;
  member: string;
  cancelled: boolean;
}

const EMPTY: Filters = { text: "", kind: ALL, envelope: ALL, account: ALL, month: ALL, member: ALL, cancelled: false };

/** Todos los movimientos del libro compartido con filtros, cancelar y exportar. */
export function MovementsPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const today = useToday();
  const { openRecord } = useLedgerActions();
  const movements = useAppSelector(selectMovements);
  const accounts = useAppSelector(selectAccounts);
  const envelopes = useAppSelector(selectEnvelopes);
  const balances = useAppSelector(selectBalances);
  const members = useAppSelector(selectMemberNames);
  const params = useSearchParams();
  // /movimientos?sobre=<id> (desde el detalle de un sobre) llega filtrado por ese sobre.
  const [filters, setFilters] = useState<Filters>(() => ({ ...EMPTY, envelope: params.get("sobre") ?? ALL }));
  const [limit, setLimit] = useState(PAGE);
  const names: MovementNames = { accounts, envelopes, movements, members };
  const set = (patch: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setLimit(PAGE);
  };

  const months = useMemo(() => {
    const first = movements.reduce((min, movement) => (movement.date < min ? movement.date : min), today);
    const count = Math.min(36, (Number(today.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(first.slice(5, 7)) + 1);
    return lastMonths(today, Math.max(1, count)).reverse();
  }, [movements, today]);

  const filtered = useMemo(() => {
    const text = normalizeConcept(filters.text);
    return movements
      .filter((movement) => movement.kind !== "reversal")
      .filter((movement) => !movement.splitId || splitParts(movement, movements)[0].id === movement.id)
      .filter((movement) => filters.cancelled || !balances.reversed[movement.id])
      .filter((movement) => filters.kind === ALL || movement.kind === filters.kind)
      .filter((movement) => filters.envelope === ALL || movement.envelopeId === filters.envelope || movement.toEnvelopeId === filters.envelope)
      .filter((movement) => filters.account === ALL || splitParts(movement, movements).some((part) => part.accountId === filters.account || part.toAccountId === filters.account))
      .filter((movement) => filters.month === ALL || monthOf(movement.date) === filters.month)
      .filter((movement) => filters.member === ALL || (movement.createdBy ?? "") === filters.member)
      .filter((movement) => !text || normalizeConcept(movement.concept).includes(text))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [movements, balances.reversed, filters]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const movement of filtered) {
      if (balances.reversed[movement.id]) continue;
      if (movement.kind === "income") income += movement.amountMinor;
      if (movement.kind === "expense") expense += movementTotal(movement, movements);
    }
    return { income, expense };
  }, [filtered, balances.reversed, movements]);

  const exportCsv = () => {
    const ids = new Set(filtered.flatMap((movement) => splitParts(movement, movements).map((part) => part.id)));
    downloadText(movementsFileName(today), movementsCsv(movements.filter((movement) => ids.has(movement.id)), balances.reversed, { accounts, envelopes, users: members }), "text/csv;charset=utf-8");
    toast.success(`Exportaste ${ids.size} movimientos.`);
  };

  const confirmCancel = (movement: Movement) =>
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

  const active = JSON.stringify(filters) !== JSON.stringify(EMPTY);
  const shown = filtered.slice(0, limit);
  const memberList = Object.entries(members);

  return (
    <Page>
      <PageHeader
        crumbs={["Dinero"]}
        title="Movimientos"
        description="El historial del libro compartido. Corregir es cancelar: el original queda."
        actions={
          <>
            <Button asChild variant="outline" className="hidden rounded-lg sm:inline-flex">
              <Link href="/movimientos/importar">
                <FileUp /> Importar
              </Link>
            </Button>
            <OverflowMenu
              actions={[
                { label: "Importar estado de cuenta", icon: FileUp, onSelect: () => router.push("/movimientos/importar") },
                { label: "Exportar a CSV", icon: Download, onSelect: exportCsv, disabled: !filtered.length },
              ]}
            />
            <Button className="rounded-lg" onClick={() => openRecord()}>
              <Plus /> Registrar
            </Button>
          </>
        }
      />

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b border-divider p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={filters.text}
              onChange={(event) => set({ text: event.target.value })}
              placeholder="Buscar por concepto…"
              aria-label="Buscar por concepto"
              className="h-9 rounded-lg border-transparent bg-fill pl-9 shadow-none focus-visible:bg-card"
            />
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            <FilterSelect label="Tipo" value={filters.kind} onChange={(kind) => set({ kind })} options={KIND_FILTERS.map(({ value, label }) => ({ value, label }))} />
            <FilterSelect label="Mes" value={filters.month} onChange={(month) => set({ month })} options={[{ value: ALL, label: "Todos" }, ...months.map((month) => ({ value: month, label: monthLabel(month, true) }))]} />
            <FilterSelect label="Sobre" value={filters.envelope} onChange={(envelope) => set({ envelope })} options={[{ value: ALL, label: "Todos" }, ...envelopes.map((envelope) => ({ value: envelope.id, label: envelope.archived ? `${envelope.name} (archivado)` : envelope.name }))]} />
            <FilterSelect label="Cuenta" value={filters.account} onChange={(account) => set({ account })} options={[{ value: ALL, label: "Todas" }, ...accounts.map((account) => ({ value: account.id, label: account.name }))]} />
            {memberList.length > 1 && <FilterSelect label="Registró" value={filters.member} onChange={(member) => set({ member })} options={[{ value: ALL, label: "Cualquiera" }, ...memberList.map(([value, label]) => ({ value, label }))]} />}
            <div className="flex shrink-0 items-center gap-2 rounded-lg bg-fill px-3">
              <Switch id="show-cancelled" checked={filters.cancelled} onCheckedChange={(cancelled) => set({ cancelled })} />
              <Label htmlFor="show-cancelled" className="text-xs font-normal whitespace-nowrap">
                Cancelados
              </Label>
            </div>
            {active && (
              <Button variant="ghost" size="sm" className="h-8 shrink-0 rounded-lg text-xs" onClick={() => set(EMPTY)}>
                <X /> Limpiar
              </Button>
            )}
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
            <span>{filtered.length} movimientos</span>
            <span>Gastos {formatMinor(totals.expense)}</span>
            <span>Ingresos {formatMinor(totals.income)}</span>
          </p>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={Inbox} title={active ? "Nada coincide con los filtros" : "Aún no hay movimientos"} text={active ? "Prueba con otros filtros." : "Registra un gasto o importa tu estado de cuenta."} />
        ) : (
          <>
            {/* Escritorio: tabla. */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-2.5 pl-5 font-normal">Fecha</th>
                    <th className="py-2.5 font-normal">Concepto</th>
                    <th className="py-2.5 font-normal">Tipo</th>
                    <th className="py-2.5 font-normal">Registró</th>
                    <th className="py-2.5 pr-3 text-right font-normal">Monto</th>
                    <th className="w-12 py-2.5 pr-3" aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((movement) => {
                    const cancelled = Boolean(balances.reversed[movement.id]);
                    return (
                      <tr key={movement.id} className="group border-t border-divider hover:bg-fill/60">
                        <td className="py-2.5 pl-5 whitespace-nowrap text-muted-foreground tabular-nums">{formatDay(movement.date)}</td>
                        <td className="max-w-0 py-2.5 pr-4">
                          <p className={cn("truncate font-medium", cancelled && "text-muted-foreground line-through")}>{movement.concept}</p>
                          <p className="truncate text-xs text-muted-foreground">{movementRoute(movement, names)}</p>
                        </td>
                        <td className="py-2.5 pr-4 whitespace-nowrap text-muted-foreground">{cancelled ? "Cancelado" : MOVEMENT_LABELS[movement.kind]}</td>
                        <td className="py-2.5 pr-4 whitespace-nowrap text-muted-foreground">{movement.createdBy ? (members[movement.createdBy] ?? movement.createdBy) : "—"}</td>
                        <td className={cn("py-2.5 pr-3 text-right font-semibold whitespace-nowrap tabular-nums", movement.kind === "income" && "text-success", cancelled && "text-muted-foreground line-through")}>
                          {movement.kind === "income" ? "+" : movement.kind === "expense" ? "−" : ""}
                          {formatMinor(movementTotal(movement, movements))}
                        </td>
                        <td className="py-2.5 pr-3">
                          {!cancelled && (
                            <Button variant="ghost" size="icon-sm" aria-label={`Cancelar ${movement.concept}`} onClick={() => confirmCancel(movement)} className="rounded-lg text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100 pointer-coarse:opacity-100">
                              <Undo2 />
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Celular: lista. */}
            <ul className="divide-y divide-divider px-4 md:hidden">
              {shown.map((movement) => {
                const cancelled = Boolean(balances.reversed[movement.id]);
                return (
                  <li key={movement.id} className="flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <MovementRow movement={movement} names={names} cancelled={cancelled} />
                    </div>
                    {!cancelled && (
                      <Button variant="ghost" size="icon" aria-label={`Cancelar ${movement.concept}`} onClick={() => confirmCancel(movement)} className="shrink-0 rounded-lg text-muted-foreground">
                        <Undo2 />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            {filtered.length > limit && (
              <div className="border-t border-divider p-3 text-center">
                <Button variant="ghost" className="rounded-lg" onClick={() => setLimit((value) => value + PAGE)}>
                  Mostrar más ({filtered.length - limit} restantes)
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </Page>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: readonly { value: string; label: string }[] }) {
  const changed = value !== ALL;
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} size="sm" className={cn("h-8 w-auto shrink-0 gap-1 rounded-lg border-transparent bg-fill text-xs shadow-none", changed && "font-semibold text-foreground")}>
        <span className="text-muted-foreground">{label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
