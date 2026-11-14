"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeftRight, CreditCard, Inbox, Pencil, Plus, Receipt, Undo2, Wallet } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { OverflowMenu } from "@/components/shell/OverflowMenu";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { StatTile } from "@/components/shell/StatTile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/core/toast";
import { formatDay } from "@/features/ledger/components/format";
import { useCoverEnvelope, useLedgerActions } from "@/features/ledger/components/shared/ledgerActions";
import { BUDGET_PERIOD_ADJECTIVES, BUDGET_PERIOD_CURRENT, budgetGoal, type BudgetStatus } from "@/features/ledger/domain/budget";
import type { EnvelopePeriodSummary } from "@/features/ledger/domain/envelopePeriod";
import { UNASSIGNED_ENVELOPE_ID } from "@/features/ledger/domain/envelopes";
import { formatMinor } from "@/features/ledger/domain/money";
import type { BudgetPeriod } from "@/features/ledger/domain/types";
import { selectEnvelopePeriods, selectMoneyBreakdown } from "@/features/ledger/selector";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { showDialog } from "@/utils/dialogService";
import { KIND_LABELS, signOf, sortByRecent, type EnvelopeDocument } from "../../domain/document";
import type { EnvelopeItem } from "../../domain/envelopeView";
import { BreakdownRows } from "../EnvelopeDetailCard";
import { useLedgerData } from "../useLedgerData";
import { EnvelopeCard } from "./EnvelopeCard";
import { EnvelopeWallet } from "./EnvelopeWallet";

/** Cuántos movimientos del periodo se ven en el detalle (el resto, en Movimientos). */
const RECENT = 12;

interface EnvelopesListProps {
  period: BudgetPeriod;
  /** Editar o crear un sobre (el diálogo vive en la sección). */
  onEdit: (item: EnvelopeItem) => void;
  onCreate: () => void;
}

/**
 * Sobres como tarjetas de colores. En computadora: la cartera con tu dinero,
 * las cifras, las tarjetas en cuadrícula y el detalle del elegido a la derecha.
 * En el celular: un carrusel de tarjetas y, debajo, el detalle del que está al
 * frente. Cada sobre se lee con la cuenta del periodo (semana, quincena o mes).
 */
export function EnvelopesList({ period, onEdit, onCreate }: EnvelopesListProps) {
  const today = useToday();
  const { loaded, envelopes, budgets } = useLedgerData();
  const summaries = useAppSelector((state) => selectEnvelopePeriods(state, today, period));
  const breakdown = useAppSelector(selectMoneyBreakdown);
  const isDesktop = useIsDesktop();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);

  // En el carrusel, el sobre elegido es el que queda al frente al deslizar.
  const count = envelopes.length;
  useEffect(() => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const front = entries.find((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.6);
        const id = front?.target.getAttribute("data-envelope");
        if (id) setSelectedId(id);
      },
      { root: carousel, threshold: 0.6 },
    );
    carousel.querySelectorAll("[data-envelope]").forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [count, loaded]);

  if (!loaded) return <p className="py-10 text-center text-sm text-muted-foreground">Abriendo tu libro…</p>;
  if (!envelopes.length) {
    return (
      <Card>
        <EmptyState
          icon={Inbox}
          title="Aún no tienes sobres"
          text="Crea uno para apartar dinero para algo."
          action={
            <Button onClick={onCreate}>
              <Plus /> Nuevo sobre
            </Button>
          }
        />
      </Card>
    );
  }

  const selected = envelopes.find((item) => item.id === selectedId) ?? envelopes[0];
  const regular = envelopes.filter((item) => !item.card);
  const cards = envelopes.filter((item) => item.card);
  const overdrawn = envelopes.filter((item) => (summaries[item.id]?.closingMinor ?? 0) < 0).length;
  // Lo gastado en el periodo por todos los sobres (sin pagos de tarjeta: el gasto se contó al comprar).
  const spentMinor = envelopes.reduce((sum, item) => sum + (summaries[item.id]?.spentMinor ?? 0), 0);
  // Asoman de la cartera los sobres con más saldo (el mayor, al frente).
  const walletItems = [...regular].sort((a, b) => (summaries[a.id]?.closingMinor ?? 0) - (summaries[b.id]?.closingMinor ?? 0)).slice(-3);

  /** Elegir desde la cartera o el carrusel: en el celular, la tarjeta pasa al frente. */
  const pick = (id: string) => {
    setSelectedId(id);
    carouselRef.current?.querySelector(`[data-envelope="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };

  const card = (item: EnvelopeItem) => {
    const summary = summaries[item.id];
    return summary ? <EnvelopeCard item={item} summary={summary} budget={budgets[item.id]} selected={isDesktop && item.id === selected.id} onSelect={() => pick(item.id)} /> : null;
  };

  const detail = summaries[selected.id] && <EnvelopeDetail item={selected} summary={summaries[selected.id]} budget={budgets[selected.id]} breakdownMinor={breakdown} onEdit={() => onEdit(selected)} />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-8">
        {/* Aire arriba: al pasar el cursor las tarjetas se abren hacia arriba sin tapar el encabezado. */}
        <div className="hidden pt-14 lg:block">
          <EnvelopeWallet items={walletItems} summaries={summaries} totalMinor={breakdown.totalMinor} unassignedMinor={breakdown.unassignedMinor} onSelect={pick} />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            primary
            className="col-span-2 lg:col-span-1"
            label="Sin repartir"
            value={<span className="tabular-nums">{formatMinor(breakdown.unassignedMinor)}</span>}
            tone={breakdown.unassignedMinor < 0 ? "danger" : "default"}
            hint="En Disponible, listo para apartar"
          />
          <StatTile label="Apartado en sobres" value={<span className="tabular-nums">{formatMinor(breakdown.assignedMinor)}</span>} hint="Con reservas de tarjetas" />
          <StatTile label={`Gastado ${BUDGET_PERIOD_CURRENT[period]}`} value={<span className="tabular-nums">{formatMinor(spentMinor)}</span>} hint="Entre todos los sobres" />
          <StatTile
            className="col-span-2 lg:col-span-1"
            label="Sobregirados"
            value={<span className="tabular-nums">{overdrawn}</span>}
            tone={overdrawn ? "danger" : "default"}
            hint={overdrawn ? "Cúbrelos con otro sobre" : "Todo en orden"}
          />
        </div>
      </div>

      {/* Celular: carrusel de tarjetas. */}
      <div className="lg:hidden">
        <div ref={carouselRef} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pt-1 pb-3 [scrollbar-width:none] sm:-mx-6 sm:px-6" aria-label="Sobres">
          {envelopes.map((item) => (
            <div key={item.id} className="w-[84%] max-w-sm shrink-0 snap-center">
              {card(item)}
            </div>
          ))}
          <div className="w-[84%] max-w-sm shrink-0 snap-center">
            <NewEnvelopeTile onCreate={onCreate} />
          </div>
        </div>
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {envelopes.map((item) => (
            <span key={item.id} className={cn("h-1.5 rounded-full bg-foreground/20 transition-all", item.id === selected.id ? "w-4 bg-foreground/70" : "w-1.5")} />
          ))}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
        {/* Computadora: cuadrícula de tarjetas por grupo. */}
        <div className="hidden flex-col gap-6 lg:flex">
          <CardGroup title="Sobres" items={regular} summaries={summaries}>
            {regular.map((item) => (
              <li key={item.id}>{card(item)}</li>
            ))}
            <li>
              <NewEnvelopeTile onCreate={onCreate} />
            </li>
          </CardGroup>
          {cards.length > 0 && (
            <CardGroup title="Reservas para tarjetas" items={cards} summaries={summaries}>
              {cards.map((item) => (
                <li key={item.id}>{card(item)}</li>
              ))}
            </CardGroup>
          )}
        </div>
        <Card className="lg:sticky lg:top-4">{detail}</Card>
      </div>
    </div>
  );
}

function CardGroup({ title, items, summaries, children }: { title: string; items: readonly EnvelopeItem[]; summaries: Readonly<Record<string, EnvelopePeriodSummary>>; children: ReactNode }) {
  const total = items.reduce((sum, item) => sum + (summaries[item.id]?.closingMinor ?? 0), 0);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <span className="text-sm text-muted-foreground tabular-nums">{formatMinor(total)}</span>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{children}</ul>
    </section>
  );
}

function NewEnvelopeTile({ onCreate }: { onCreate: () => void }) {
  return (
    <button
      type="button"
      onClick={onCreate}
      className="flex aspect-[1.586/1] w-full flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-border text-sm font-medium text-muted-foreground outline-none transition-colors hover:border-foreground/30 hover:bg-fill hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <Plus className="size-6" strokeWidth={1.75} aria-hidden="true" />
      Nuevo sobre
    </button>
  );
}

type Direction = "all" | "in" | "out";

/** Cómo se llama cada renglón de la cuenta según el tipo de sobre. */
function tallyLabels(item: EnvelopeItem) {
  if (item.id === UNASSIGNED_ENVELOPE_ID) return { in: "Entró", movedOut: "Repartiste a sobres", spent: "Gastaste", paid: "Pagaste tarjeta" };
  if (item.card) return { in: "Apartaste a mano", movedOut: "Pasaste a otros sobres", spent: "Salió para gastos", paid: `Pagaste ${item.card.name}` };
  return { in: "Apartaste", movedOut: "Pasaste a otros sobres", spent: "Gastaste", paid: "Pagaste tarjeta" };
}

interface EnvelopeDetailProps {
  item: EnvelopeItem;
  summary: EnvelopePeriodSummary;
  budget?: BudgetStatus;
  breakdownMinor: ReturnType<typeof selectMoneyBreakdown>;
  onEdit: () => void;
}

/** Detalle de un sobre: cuánto te queda, la cuenta del periodo, la meta, acciones y movimientos. */
function EnvelopeDetail({ item, summary, budget, breakdownMinor, onEdit }: EnvelopeDetailProps) {
  const { documentsFor, archive, cancel } = useLedgerData();
  const { openRecord, openMove } = useLedgerActions();
  const cover = useCoverEnvelope();
  const [direction, setDirection] = useState<Direction>("all");
  const isAvailable = item.id === UNASSIGNED_ENVELOPE_ID;
  // "Al día" solo en sobres de gasto con meta (comida, súper…), no en ahorro ni en Disponible.
  const forSpending = Boolean(budget) && !isAvailable && !item.card;
  const labels = tallyLabels(item);
  const current = BUDGET_PERIOD_CURRENT[summary.period];
  const documents = sortByRecent(documentsFor(item.id)).filter((document) => document.date >= summary.start);
  const shown = documents.filter((document) => direction === "all" || document.direction === direction);
  const range = `${formatDay(summary.start)} – ${formatDay(summary.end)}`;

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

  // La reserva de una tarjeta no es un sobre de gasto: ahí entran tus compras con la tarjeta y sale el pago.
  const card = item.card;
  const manualInMinor = summary.inMinor - summary.purchasesMinor;
  const rows: { label: string; sign: string; value: number; show: boolean }[] = card
    ? [
        { label: `Apartado antes de ${current}`, sign: "", value: summary.openingMinor, show: true },
        { label: `Compras con ${card.name}`, sign: "+", value: summary.purchasesMinor, show: true },
        { label: labels.in, sign: "+", value: manualInMinor, show: manualInMinor > 0 },
        { label: labels.movedOut, sign: "−", value: summary.movedOutMinor, show: summary.movedOutMinor > 0 },
        { label: labels.spent, sign: "−", value: summary.spentMinor, show: summary.spentMinor > 0 },
        { label: labels.paid, sign: "−", value: summary.paidMinor, show: true },
      ]
    : [
        { label: "Venías con", sign: "", value: summary.openingMinor, show: true },
        { label: labels.in, sign: "+", value: summary.inMinor, show: true },
        { label: labels.movedOut, sign: "−", value: summary.movedOutMinor, show: summary.movedOutMinor > 0 },
        { label: labels.spent, sign: "−", value: summary.spentMinor, show: true },
        { label: labels.paid, sign: "−", value: summary.paidMinor, show: summary.paidMinor > 0 },
      ];
  const closingLabel = card ? "Apartado para pagar" : "Te queda";
  const debtMinor = card ? Math.round(card.debt * 100) : 0;
  const unbackedMinor = Math.max(0, debtMinor - Math.max(0, summary.closingMinor));

  return (
    <section aria-label={`Detalle de ${item.name}`} className="flex flex-col gap-5 px-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold tracking-tight text-foreground">{item.name}</h2>
          {item.description && <p className="text-sm leading-snug text-muted-foreground">{item.description}</p>}
        </div>
        <OverflowMenu
          label={`Más acciones de ${item.name}`}
          actions={[
            { label: "Editar sobre", icon: Pencil, onSelect: onEdit },
            ...(isAvailable || item.card ? [] : [{ label: "Archivar sobre", onSelect: onArchive, destructive: true }]),
          ]}
        />
      </div>

      {/* Las dos cifras que importan: lo que queda y lo que se fue en el periodo. */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border px-4 py-3">
          <p className="text-xs text-muted-foreground">{closingLabel}</p>
          <p className={cn("text-2xl font-semibold tracking-tight tabular-nums", summary.closingMinor < 0 ? "text-destructive" : "text-foreground")}>{formatMinor(summary.closingMinor)}</p>
          {forSpending && summary.perDayMinor !== null && (
            <p className="text-xs text-muted-foreground tabular-nums">
              ≈ {formatMinor(summary.perDayMinor)} al día · {summary.daysLeft} {summary.daysLeft === 1 ? "día" : "días"}
            </p>
          )}
        </div>
        {card ? (
          <div className="rounded-2xl border border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">Debes en {card.name}</p>
            <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">{formatMinor(debtMinor)}</p>
            <p className={cn("text-xs tabular-nums", unbackedMinor > 0 ? "text-destructive" : "text-muted-foreground")}>
              {unbackedMinor > 0 ? `${formatMinor(unbackedMinor)} sin respaldo` : "Todo respaldado"}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">Gastaste {current}</p>
            <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">{formatMinor(summary.spentMinor)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">{range}</p>
          </div>
        )}
      </div>

      {summary.closingMinor < 0 && (
        <div className="flex items-center gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <span className="flex-1">Gastaste más de lo que había en el sobre.</span>
          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => cover(item.id, -summary.closingMinor)}>
            Cubrir
          </Button>
        </div>
      )}

      {/* La cuenta del periodo: de dónde sale "te queda". */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">
          La cuenta de {current} <span className="font-normal text-muted-foreground">· {range}</span>
        </h3>
        <dl className="rounded-xl bg-fill px-4 py-1 text-sm">
          {rows
            .filter((row) => row.show)
            .map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 py-2">
                <dt className="text-muted-foreground">
                  {row.sign && <span className="inline-block w-3 text-foreground/70">{row.sign}</span>}
                  {row.label}
                </dt>
                <dd className="font-medium text-foreground tabular-nums">{formatMinor(row.value)}</dd>
              </div>
            ))}
          <div className="flex items-center justify-between gap-3 border-t border-divider py-2.5">
            <dt className="font-semibold text-foreground">
              <span className="inline-block w-3">=</span>
              {closingLabel}
            </dt>
            <dd className={cn("font-semibold tabular-nums", summary.closingMinor < 0 ? "text-destructive" : "text-foreground")}>{formatMinor(summary.closingMinor)}</dd>
          </div>
        </dl>
      </div>

      {budget && <GoalBlock budget={budget} onFund={() => cover(item.id, budget.toFundMinor, true)} />}

      {isAvailable && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-foreground">Tu dinero contra lo apartado</h3>
          <dl className="divide-y divide-divider rounded-xl bg-fill px-4 text-sm">
            <BreakdownRows breakdown={breakdownMinor} />
          </dl>
        </div>
      )}

      {card && (
        <div className="flex items-start gap-3 rounded-xl bg-fill px-4 py-3 text-sm">
          <CreditCard className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="flex-1 text-muted-foreground">
            Aquí no se registran gastos. Cuando compras con <span className="font-medium text-foreground">{card.name}</span>, eliges el sobre de lo que compraste (Despensa, Gasolina…) y ese dinero se aparta aquí solo, listo para pagarla.{" "}
            <Link href="/cuentas" className="font-medium whitespace-nowrap text-link underline-offset-2 hover:underline">
              Ver tarjeta
            </Link>
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {isAvailable ? (
          <>
            <Button className="rounded-lg" onClick={() => openRecord({ kind: "income" })}>
              <Wallet /> Registrar ingreso
            </Button>
            <Button variant="outline" className="rounded-lg" onClick={() => openMove({ from: item.id })}>
              <ArrowLeftRight /> Repartir
            </Button>
          </>
        ) : card ? (
          <>
            <Button className="rounded-lg" onClick={() => openRecord({ kind: "cardPayment", toAccountId: card.accountId })}>
              <CreditCard /> Pagar {card.name}
            </Button>
            <Button variant="outline" className="rounded-lg" onClick={() => openMove({ to: item.id })}>
              <ArrowLeftRight /> Apartar aquí
            </Button>
          </>
        ) : (
          <>
            <Button className="rounded-lg" onClick={() => openRecord({ kind: "expense", envelopeId: item.id })}>
              <Receipt /> Registrar gasto
            </Button>
            <Button variant="outline" className="rounded-lg" onClick={() => openMove({ to: item.id })}>
              <ArrowLeftRight /> Apartar aquí
            </Button>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2 pb-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Movimientos de {current} <span className="font-normal text-muted-foreground tabular-nums">· {documents.length}</span>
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
          <p className="py-4 text-center text-sm text-muted-foreground">{documents.length ? "Nada con este filtro." : `Sin movimientos ${current}.`}</p>
        )}
        <Link
          href={`/movimientos?sobre=${encodeURIComponent(item.id)}`}
          className="self-start rounded-md text-sm font-medium text-link underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          Ver todo el historial en Movimientos
        </Link>
      </div>
    </section>
  );
}

/** La meta del sobre: cuánto apartar por periodo, lo gastado contra ella y el atajo para apartar lo que falta. */
function GoalBlock({ budget, onFund }: { budget: BudgetStatus; onFund: () => void }) {
  const goal = budgetGoal(budget);
  const ratio = Math.min(1, budget.spentMinor / budget.amountMinor);
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-fill px-4 py-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-foreground">Meta {BUDGET_PERIOD_ADJECTIVES[budget.period]}</span>
        <span className="text-muted-foreground tabular-nums">
          Gastado <span className="font-medium text-foreground">{formatMinor(budget.spentMinor)}</span> de {formatMinor(budget.amountMinor)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Gastado de la meta"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        className="h-1.5 overflow-hidden rounded-full bg-background"
      >
        <div className={cn("h-full rounded-full", goal.tone === "over" ? "bg-destructive" : ratio >= 0.85 ? "bg-warning" : "bg-link")} style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <span className={cn("tabular-nums", goal.tone === "over" ? "text-destructive" : "text-muted-foreground")}>{goal.text}</span>
        {budget.toFundMinor > 0 && (
          <button type="button" onClick={onFund} className="font-medium text-link underline-offset-2 hover:underline">
            Apartar {formatMinor(budget.toFundMinor)}
          </button>
        )}
      </div>
    </div>
  );
}
