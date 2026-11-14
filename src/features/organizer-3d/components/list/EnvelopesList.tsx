"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeftRight, CreditCard, Inbox, Pencil, Plus, Receipt, Undo2, Wallet } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { OverflowMenu } from "@/components/shell/OverflowMenu";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { StatTile } from "@/components/shell/StatTile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaHeader, CredenzaTitle } from "@/components/ui/responsive-dialog";
import { toast } from "@/core/toast";
import { formatDay } from "@/features/ledger/components/format";
import { useCoverEnvelope, useLedgerActions } from "@/features/ledger/components/shared/ledgerActions";
import type { BudgetStatus } from "@/features/ledger/domain/budget";
import { UNASSIGNED_ENVELOPE_ID } from "@/features/ledger/domain/envelopes";
import { formatMinor } from "@/features/ledger/domain/money";
import { selectMoneyBreakdown } from "@/features/ledger/selector";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { cn } from "@/lib/utils";
import { showDialog } from "@/utils/dialogService";
import { KIND_LABELS, signOf, sortByRecent, type EnvelopeDocument } from "../../domain/document";
import type { EnvelopeItem } from "../../domain/envelopeView";
import { BreakdownRows } from "../EnvelopeDetailCard";
import { ENVELOPE_ICONS } from "../envelopeIcons";
import { useLedgerData } from "../useLedgerData";

/** Cuántos movimientos se ven en el detalle (el resto, en Movimientos filtrado por el sobre). */
const RECENT = 12;

const minor = (item: EnvelopeItem) => Math.round(item.amount * 100);

interface EnvelopesListProps {
  /** Editar o crear un sobre (el diálogo vive en la sección). */
  onEdit: (item: EnvelopeItem) => void;
  onCreate: () => void;
}

/**
 * Sobres en lista: cuánto hay sin repartir, cada sobre con su saldo y
 * presupuesto, y el detalle del elegido (acciones y sus movimientos). En
 * computadora el detalle va a la derecha; en el celular se abre en una hoja.
 */
export function EnvelopesList({ onEdit, onCreate }: EnvelopesListProps) {
  const { loaded, envelopes, budgets } = useLedgerData();
  const breakdown = useAppSelector(selectMoneyBreakdown);
  const isDesktop = useIsDesktop();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  if (!loaded) return <p className="py-10 text-center text-sm text-muted-foreground">Abriendo tu libro…</p>;
  if (!envelopes.length) {
    return (
      <Card>
        <EmptyState icon={Inbox} title="Aún no tienes sobres" text="Crea uno para apartar dinero para algo." action={<Button onClick={onCreate}><Plus /> Nuevo sobre</Button>} />
      </Card>
    );
  }

  const selected = envelopes.find((item) => item.id === selectedId) ?? envelopes[0];
  const regular = envelopes.filter((item) => !item.card);
  const cards = envelopes.filter((item) => item.card);
  const overdrawn = envelopes.filter((item) => item.amount < 0);

  const pick = (id: string) => {
    setSelectedId(id);
    if (!isDesktop) setSheetOpen(true);
  };
  // En el celular la hoja se cierra antes de abrir otro diálogo encima.
  const detail = (
    <EnvelopeDetail
      item={selected}
      budget={budgets[selected.id]}
      onEdit={() => onEdit(selected)}
      beforeAction={() => setSheetOpen(false)}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile
          primary
          className="col-span-2 sm:col-span-1"
          label="Sin repartir"
          value={<span className="tabular-nums">{formatMinor(breakdown.unassignedMinor)}</span>}
          tone={breakdown.unassignedMinor < 0 ? "danger" : "default"}
          hint="En Disponible, listo para apartar"
        />
        <StatTile label="Apartado en sobres" value={<span className="tabular-nums">{formatMinor(breakdown.assignedMinor)}</span>} hint="Incluye reservas de tarjetas" />
        <StatTile
          label="Sobregirados"
          value={<span className="tabular-nums">{overdrawn.length}</span>}
          tone={overdrawn.length ? "danger" : "default"}
          hint={overdrawn.length ? "Cúbrelos con otro sobre" : "Todo en orden"}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="flex flex-col gap-4">
          <EnvelopeGroup title="Sobres" items={regular} budgets={budgets} selectedId={isDesktop ? selected.id : null} onPick={pick} />
          {cards.length > 0 && <EnvelopeGroup title="Reservas para tarjetas" items={cards} budgets={budgets} selectedId={isDesktop ? selected.id : null} onPick={pick} />}
        </div>
        {isDesktop && <Card className="sticky top-4">{detail}</Card>}
      </div>

      {!isDesktop && (
        <Credenza open={sheetOpen} onOpenChange={setSheetOpen}>
          <CredenzaContent>
            <CredenzaHeader className="sr-only">
              <CredenzaTitle>{selected.name}</CredenzaTitle>
              <CredenzaDescription>Detalle del sobre</CredenzaDescription>
            </CredenzaHeader>
            <div className="max-h-[80dvh] overflow-y-auto pb-6">{detail}</div>
          </CredenzaContent>
        </Credenza>
      )}
    </div>
  );
}

interface EnvelopeGroupProps {
  title: string;
  items: readonly EnvelopeItem[];
  budgets: Readonly<Record<string, BudgetStatus>>;
  selectedId: string | null;
  onPick: (id: string) => void;
}

function EnvelopeGroup({ title, items, budgets, selectedId, onPick }: EnvelopeGroupProps) {
  const total = items.reduce((sum, item) => sum + minor(item), 0);
  return (
    <Card className="gap-2 pb-2">
      <CardHeader className="flex flex-row items-baseline justify-between">
        <CardTitle>{title}</CardTitle>
        <span className="text-sm font-medium text-muted-foreground tabular-nums">{formatMinor(total)}</span>
      </CardHeader>
      <ul className="flex flex-col px-2">
        {items.map((item) => (
          <li key={item.id}>
            <EnvelopeRow item={item} budget={budgets[item.id]} selected={item.id === selectedId} onPick={() => onPick(item.id)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function EnvelopeIconTile({ item, size = "md" }: { item: EnvelopeItem; size?: "md" | "lg" }) {
  const Icon = ENVELOPE_ICONS[item.icon];
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center rounded-xl", size === "lg" ? "size-12" : "size-10")}
      style={{ backgroundColor: `color-mix(in oklch, ${item.color} 24%, var(--card))`, color: `color-mix(in oklch, ${item.color} 70%, var(--foreground))` }}
    >
      <Icon className={size === "lg" ? "size-6" : "size-5"} strokeWidth={1.8} />
    </span>
  );
}

function EnvelopeRow({ item, budget, selected, onPick }: { item: EnvelopeItem; budget?: BudgetStatus; selected: boolean; onPick: () => void }) {
  const overdrawn = item.amount < 0;
  const over = budget && budget.remainingMinor < 0;
  const subtitle = item.card
    ? `Debes ${formatMinor(Math.round(item.card.debt * 100))} en ${item.card.name}`
    : budget
      ? `${formatMinor(budget.spentMinor)} de ${formatMinor(budget.amountMinor)} ${budget.period === "week" ? "esta semana" : "este mes"}`
      : item.description;
  return (
    <button
      type="button"
      aria-current={selected || undefined}
      onClick={onPick}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors hover:bg-fill focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:py-3",
        selected && "bg-fill-selected hover:bg-fill-selected",
      )}
    >
      <EnvelopeIconTile item={item} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-foreground">{item.name}</span>
          {overdrawn && (
            <Badge variant="destructive" className="shrink-0">
              <AlertTriangle aria-hidden="true" /> Sobregirado
            </Badge>
          )}
        </span>
        {subtitle && <span className={cn("block truncate text-xs tabular-nums", over ? "text-destructive" : "text-muted-foreground")}>{subtitle}</span>}
        {budget && (
          <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-fill" aria-hidden="true">
            <span
              className={cn("block h-full rounded-full", over ? "bg-destructive" : budget.spentMinor / budget.amountMinor >= 0.85 ? "bg-warning" : "bg-primary")}
              style={{ width: `${Math.min(1, budget.spentMinor / budget.amountMinor) * 100}%` }}
            />
          </span>
        )}
      </span>
      <span className={cn("shrink-0 text-right font-semibold tabular-nums", overdrawn ? "text-destructive" : "text-foreground")}>{formatMinor(minor(item))}</span>
    </button>
  );
}

type Direction = "all" | "in" | "out";

interface EnvelopeDetailProps {
  item: EnvelopeItem;
  budget?: BudgetStatus;
  onEdit: () => void;
  /** Antes de abrir un diálogo (en el celular cierra la hoja). */
  beforeAction: () => void;
}

/** Detalle de un sobre: saldo, presupuesto o desglose, acciones y sus movimientos. */
function EnvelopeDetail({ item, budget, onEdit, beforeAction }: EnvelopeDetailProps) {
  const { documentsFor, archive, cancel } = useLedgerData();
  const { openRecord, openMove } = useLedgerActions();
  const cover = useCoverEnvelope();
  const breakdown = useAppSelector(selectMoneyBreakdown);
  const [direction, setDirection] = useState<Direction>("all");
  const isAvailable = item.id === UNASSIGNED_ENVELOPE_ID;
  const balance = minor(item);
  const documents = sortByRecent(documentsFor(item.id));
  const shown = documents.filter((document) => direction === "all" || document.direction === direction);

  const act = (run: () => void) => () => {
    beforeAction();
    run();
  };

  const onArchive = () =>
    showDialog({
      type: "question",
      title: `¿Archivar ${item.name}?`,
      message: "Deja de aparecer y su historial se conserva. Solo se archivan sobres vacíos.",
      confirmText: "Archivar",
      cancelText: "Cancelar",
      onConfirm: () => {
        void archive(item.id)
          .then(() => toast.success(`${item.name} se archivó.`))
          .catch(() => undefined);
      },
    });

  const onCancel = (document: EnvelopeDocument) =>
    showDialog({
      type: "question",
      title: "¿Cancelar este movimiento?",
      message: `${document.concept} (${formatMinor(document.amountMinor)}). Se registra una cancelación con fecha de hoy y los saldos vuelven a como estaban; el original queda en el historial.`,
      confirmText: "Cancelar movimiento",
      cancelText: "No",
      onConfirm: () => {
        void cancel(document.movementId)
          .then(() => toast.success(`Cancelado: ${document.concept}.`))
          .catch(() => undefined);
      },
    });

  return (
    <section aria-label={`Detalle de ${item.name}`} className="flex flex-col gap-5 px-5">
      <div className="flex items-start gap-3">
        <EnvelopeIconTile item={item} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold tracking-tight text-foreground">{item.name}</h2>
          {item.description && <p className="text-sm leading-snug text-muted-foreground">{item.description}</p>}
        </div>
        <OverflowMenu
          label={`Más acciones de ${item.name}`}
          actions={[
            { label: "Editar sobre", icon: Pencil, onSelect: act(onEdit) },
            ...(isAvailable || item.card ? [] : [{ label: "Archivar sobre", onSelect: onArchive, destructive: true }]),
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className={cn("text-3xl font-semibold tracking-tight tabular-nums", balance < 0 ? "text-destructive" : "text-foreground")}>{formatMinor(balance)}</p>
        {balance < 0 && (
          <Button size="sm" variant="outline" className="rounded-lg" onClick={act(() => cover(item.id, -balance))}>
            Cubrir sobregiro
          </Button>
        )}
      </div>

      {isAvailable ? (
        <dl className="divide-y divide-divider rounded-xl bg-fill px-4 text-sm">
          <BreakdownRows breakdown={breakdown} />
        </dl>
      ) : item.card ? (
        <div className="flex items-center gap-3 rounded-xl bg-fill px-4 py-3 text-sm">
          <CreditCard className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1">
            Reserva para pagar <span className="font-medium">{item.card.name}</span> · debes <span className="font-medium tabular-nums">{formatMinor(Math.round(item.card.debt * 100))}</span>
          </span>
          <Link href="/cuentas" className="font-medium text-primary underline-offset-2 hover:underline">
            Ver tarjeta
          </Link>
        </div>
      ) : (
        budget && <BudgetBlock budget={budget} onFund={act(() => cover(item.id, budget.toFundMinor, true))} />
      )}

      <div className="grid grid-cols-2 gap-2">
        {isAvailable ? (
          <>
            <Button className="rounded-lg" onClick={act(() => openRecord({ kind: "income" }))}>
              <Wallet /> Registrar ingreso
            </Button>
            <Button variant="outline" className="rounded-lg" onClick={act(() => openMove({ from: item.id }))}>
              <ArrowLeftRight /> Repartir
            </Button>
          </>
        ) : (
          <>
            <Button className="rounded-lg" onClick={act(() => openRecord({ kind: "expense", envelopeId: item.id }))}>
              <Receipt /> Registrar gasto
            </Button>
            <Button variant="outline" className="rounded-lg" onClick={act(() => openMove({ to: item.id }))}>
              <ArrowLeftRight /> Apartar aquí
            </Button>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Movimientos <span className="font-normal text-muted-foreground tabular-nums">· {documents.length}</span>
          </h3>
          <SegmentedControl
            size="sm"
            label="Filtrar movimientos del sobre"
            value={direction}
            onChange={setDirection}
            options={[
              { value: "all", label: "Todo" },
              { value: "in", label: "Entradas" },
              { value: "out", label: "Salidas" },
            ]}
          />
        </div>
        {shown.length ? (
          <ul className="divide-y divide-divider text-sm">
            {shown.slice(0, RECENT).map((document) => (
              <li key={document.id} className="flex items-center gap-3 py-2.5">
                <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">{formatDay(document.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{document.concept}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[KIND_LABELS[document.kind], ...document.details.slice(0, 1).map((detail) => detail.value)].join(" · ")}
                  </span>
                </span>
                <span className={cn("shrink-0 font-medium tabular-nums", document.direction === "in" ? "text-success" : "text-foreground")}>
                  {signOf(document)}
                  {formatMinor(document.amountMinor)}
                </span>
                <OverflowMenu label={`Acciones de ${document.concept}`} actions={[{ label: "Cancelar movimiento", icon: Undo2, onSelect: () => onCancel(document), destructive: true }]} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">{documents.length ? "Nada con este filtro." : "Este sobre aún no tiene movimientos."}</p>
        )}
        {documents.length > 0 && (
          <Link
            href={`/movimientos?sobre=${encodeURIComponent(item.id)}`}
            onClick={beforeAction}
            className="self-start rounded-md text-sm font-medium text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {documents.length > RECENT ? `Ver los ${documents.length} en Movimientos` : "Ver en Movimientos"}
          </Link>
        )}
      </div>
    </section>
  );
}

/** Gastado contra presupuesto, con atajo para apartar lo que falta. */
function BudgetBlock({ budget, onFund }: { budget: BudgetStatus; onFund: () => void }) {
  const over = budget.remainingMinor < 0;
  const ratio = Math.min(1, budget.spentMinor / budget.amountMinor);
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-fill px-4 py-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-muted-foreground">Presupuesto {budget.period === "week" ? "semanal" : "mensual"}</span>
        <span className="font-medium tabular-nums">
          {formatMinor(budget.spentMinor)} <span className="font-normal text-muted-foreground">de {formatMinor(budget.amountMinor)}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Gastado del presupuesto"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        className="h-1.5 overflow-hidden rounded-full bg-background"
      >
        <div className={cn("h-full rounded-full", over ? "bg-destructive" : ratio >= 0.85 ? "bg-warning" : "bg-primary")} style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <span className={cn("tabular-nums", over ? "text-destructive" : "text-muted-foreground")}>
          {over ? `Te pasaste por ${formatMinor(-budget.remainingMinor)}` : `Quedan ${formatMinor(budget.remainingMinor)}`} · hasta el {formatDay(budget.end)}
        </span>
        {budget.toFundMinor > 0 && (
          <button type="button" onClick={onFund} className="font-medium text-primary underline-offset-2 hover:underline">
            Apartar {formatMinor(budget.toFundMinor)}
          </button>
        )}
      </div>
    </div>
  );
}
