"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Archive, ArrowLeftRight, CalendarClock, CreditCard, Minus, Pencil, PiggyBank, Plus, Scale } from "lucide-react";
import { Amount, AmountPanel, type AmountRow } from "@/components/figures/Amount";
import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { showDialog } from "@/utils/dialogService";
import { newId } from "@/utils/newId";
import { filteredField, sanitizeAmountText } from "@/utils/numericInput";
import type { AccountPosition } from "../../domain/balances";
import { paymentDueSoon, type CardSummary } from "../../domain/cards";
import { checkStash, STASH_NAME_MAX } from "../../domain/categories";
import { formatMinor, minorToInput, parseAmountMinor } from "../../domain/money";
import { nextColor } from "../../domain/palette";
import type { Stash } from "../../domain/types";
import { archiveStash, saveStash } from "../../ledgerSlice";
import { selectAccountPositions, selectAccounts, selectActiveStashes, selectBalances, selectCardSummaries, selectStashes, selectStashSummaries } from "../../selector";
import { AccountsSettings } from "../AccountsSettings";
import { dueText, formatDay } from "../format";
import { ColorPicker } from "../shared/ColorPicker";
import { useLedgerActions } from "../shared/ledgerActions";
import { AccountBadge, CategoryBadge } from "../shared/visuals";

type Tab = "summary" | "manage";

/** Dinero: cada cuenta desglosada (libre, apartados, para tarjetas), las tarjetas y los apartados. */
export function MoneyPage() {
  const [tab, setTab] = useState<Tab>("summary");
  const { openRecord } = useLedgerActions();
  const today = useToday();
  const cards = useAppSelector((state) => selectCardSummaries(state, today));
  return (
    <Page>
      <PageHeader
        crumbs={["Dinero"]}
        title="Efectivo, débito y tarjetas"
        description="Lo que cuentas en tu cartera y lo que ves en tu banco, y de qué es cada peso."
        actions={
          <>
            {cards.length > 0 && (
              <Button variant="outline" className="hidden rounded-lg sm:inline-flex" onClick={() => openRecord({ kind: "cardPayment" })}>
                <CreditCard /> Pagar tarjeta
              </Button>
            )}
            <Button asChild variant="outline" className="rounded-lg">
              <Link href="/dinero/cuadrar">
                <Scale /> Cuadrar
              </Link>
            </Button>
            <Button className="rounded-lg" onClick={() => openRecord({ kind: "transfer" })}>
              <ArrowLeftRight /> Retiro o depósito
            </Button>
          </>
        }
        tabs={
          <SegmentedControl
            label="Vistas de dinero"
            value={tab}
            onChange={setTab}
            options={[
              { value: "summary", label: "Resumen" },
              { value: "manage", label: "Cuentas" },
            ]}
          />
        }
      />
      {tab === "summary" ? (
        <Summary cards={cards} />
      ) : (
        <Card className="max-w-2xl">
          <CardContent>
            <AccountsSettings />
          </CardContent>
        </Card>
      )}
    </Page>
  );
}

function Summary({ cards }: { cards: readonly CardSummary[] }) {
  const today = useToday();
  const positions = useAppSelector((state) => selectAccountPositions(state, today));
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="money-accounts" className="space-y-3">
        <h2 id="money-accounts" className="text-sm font-semibold text-muted-foreground">
          Tus cuentas
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {positions.map((position) => (
            <AccountPanel key={position.account.id} position={position} cards={cards} />
          ))}
        </div>
      </section>

      {cards.length > 0 && (
        <section aria-labelledby="money-cards" className="space-y-3">
          <h2 id="money-cards" className="text-sm font-semibold text-muted-foreground">
            Tarjetas de crédito
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {cards.map((card) => (
              <CardPanel key={card.account.id} card={card} />
            ))}
          </div>
        </section>
      )}

      <StashesSection />
    </div>
  );
}

/** Una cuenta de efectivo o débito: saldo (lo que cuentas) y de qué es cada peso. */
function AccountPanel({ position, cards }: { position: AccountPosition; cards: readonly CardSummary[] }) {
  const { openRecord } = useLedgerActions();
  const balances = useAppSelector(selectBalances);
  const stashes = useAppSelector(selectStashes);
  const { account } = position;
  const stashRows: AmountRow[] = stashes
    .map((stash) => ({ stash, amount: balances.stashes[stash.id]?.[account.id] ?? 0 }))
    .filter(({ amount }) => amount !== 0)
    .map(({ stash, amount }) => ({ key: `stash:${stash.id}`, label: stash.name, value: amount, sign: "−" as const, hint: "Apartado" }));
  const cardRows: AmountRow[] = cards
    .filter((card) => card.account.card.payFromAccountId === account.id && card.reserved > 0)
    .map((card) => ({ key: `card:${card.account.id}`, label: `Para pagar ${card.account.name}`, value: card.reserved, sign: "−" as const, hint: card.deferred > 0 ? `Más ${formatMinor(card.deferred)} a meses que aún no se cobran` : undefined }));
  const short = position.freeMinor < 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2.5">
          <AccountBadge kind={account.kind} size="sm" /> {account.name}
        </CardTitle>
        <CardDescription>{account.kind === "cash" ? "Cuenta tu cartera: esto deberías tener." : "Revisa tu banco: esto deberías tener."}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Amount minor={position.balanceMinor} size="lg" />
        <AmountPanel
          rows={[
            { key: "balance", label: "Saldo", value: position.balanceMinor },
            ...stashRows,
            ...cardRows,
            { key: "free", label: "Libre para gastar", value: position.freeMinor, sign: "=", total: true, dividerBefore: true, tone: short ? "danger" : "marca" },
          ]}
        />
        {short && (
          <p className="flex items-start gap-1.5 text-xs text-destructive">
            <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {position.forCardsMinor > 0
              ? `No alcanza para pagar lo que debes: faltan ${formatMinor(-position.freeMinor)}. Saca de un apartado, deposita o paga la tarjeta con efectivo.`
              : `Faltan ${formatMinor(-position.freeMinor)}: gastaste dinero apartado. Saca esa cantidad del apartado para que cuadre.`}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => openRecord({ kind: "income", accountId: account.id })}>
            <Plus /> Ingreso
          </Button>
          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => openRecord({ kind: "setAside", accountId: account.id })}>
            <PiggyBank /> Apartar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function CardPanel({ card }: { card: CardSummary }) {
  const { openRecord } = useLedgerActions();
  const { statement } = card;
  const urgent = paymentDueSoon(statement);
  const plans = card.plans.filter((plan) => plan.next);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2.5">
          <AccountBadge kind="credit" size="sm" /> {card.account.name}
        </CardTitle>
        <CardDescription>
          Corte el {card.account.card.cutoffDay} · se paga con {card.payFrom?.name ?? "?"} · próximo corte {formatDay(card.nextCutoff)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className={cn("rounded-xl p-3", urgent ? "bg-warning/12" : "bg-fill")}>
            <p className="text-xs text-muted-foreground">Para no pagar intereses</p>
            <Amount minor={statement.amount} size="lg" tone={urgent ? "warning" : "default"} />
            <p className={cn("mt-1 text-xs", urgent ? "font-medium text-warning" : "text-muted-foreground")}>{statement.amount > 0 ? `Corte ${formatDay(statement.cutoff)}, ${dueText(statement.due, statement.daysLeft)}` : "Al corriente"}</p>
          </div>
          <div className="rounded-xl bg-fill p-3">
            <p className="text-xs text-muted-foreground">Debes en total</p>
            <Amount minor={card.debt} size="lg" />
            <p className="mt-1 text-xs text-muted-foreground">
              {formatMinor(card.reserved)} reservado en {card.payFrom?.name ?? "débito"}
            </p>
          </div>
        </div>
        {plans.length > 0 && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <CalendarClock className="size-3.5" aria-hidden="true" /> Meses sin intereses
            </p>
            <ul className="divide-y divide-divider text-sm">
              {plans.map((plan) => (
                <li key={plan.purchase.id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{plan.purchase.concept}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {plan.billed} de {plan.months} cobradas{plan.next && ` · la ${plan.next.number}.ª en el corte del ${formatDay(plan.next.cutoff)}`}
                    </span>
                  </span>
                  {plan.next && <Amount minor={plan.next.amountMinor} size="sm" />}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end">
          <Button variant="outline" className="rounded-lg" disabled={!card.debt} onClick={() => openRecord({ kind: "cardPayment", toAccountId: card.account.id, amountMinor: statement.amount || undefined })}>
            <CreditCard /> Pagar {card.account.name}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function StashesSection() {
  const summaries = useAppSelector(selectStashSummaries);
  const accounts = useAppSelector(selectAccounts);
  const { openRecord } = useLedgerActions();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section id="apartados" aria-labelledby="money-stashes" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="money-stashes" className="text-sm font-semibold text-muted-foreground">
            Apartados
          </h2>
          <p className="text-xs text-muted-foreground">Dinero guardado que no es para gastar. Puede estar en efectivo, en débito o en las dos.</p>
        </div>
        {editing !== "new" && (
          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setEditing("new")}>
            <Plus /> Nuevo apartado
          </Button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {editing === "new" && (
          <Card>
            <CardContent>
              <StashEditor onDone={() => setEditing(null)} />
            </CardContent>
          </Card>
        )}
        {summaries.map(({ stash, totalMinor, byAccount }) => (
          <Card key={stash.id}>
            <CardContent className="flex flex-col gap-3">
              {editing === stash.id ? (
                <StashEditor stash={stash} totalMinor={totalMinor} onDone={() => setEditing(null)} />
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    <CategoryBadge color={stash.color} icon="piggy" size="sm" />
                    <span className="min-w-0 flex-1 truncate font-medium">{stash.name}</span>
                    <Button size="icon-sm" variant="ghost" className="rounded-full" aria-label={`Editar ${stash.name}`} onClick={() => setEditing(stash.id)}>
                      <Pencil />
                    </Button>
                  </div>
                  <Amount minor={totalMinor} size="lg" />
                  <p className="text-xs text-muted-foreground">
                    {Object.entries(byAccount)
                      .filter(([, value]) => value !== 0)
                      .map(([accountId, value]) => {
                        const account = accounts.find((candidate) => candidate.id === accountId);
                        return `${account?.name ?? "?"} ${formatMinor(value)}`;
                      })
                      .join(" · ") || "Vacío"}
                  </p>
                  {stash.goalMinor && (
                    <div className="space-y-1">
                      <div className="h-2 overflow-hidden rounded-full bg-fill-strong" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, totalMinor / stash.goalMinor) * 100)}>
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (totalMinor / stash.goalMinor) * 100)}%` }} />
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {Math.round((totalMinor / stash.goalMinor) * 100)} % de {formatMinor(stash.goalMinor)}
                      </p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="flex-1 rounded-lg" onClick={() => openRecord({ kind: "setAside", stashId: stash.id })}>
                      <Plus /> Apartar
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1 rounded-lg" disabled={totalMinor <= 0} onClick={() => openRecord({ kind: "release", stashId: stash.id })}>
                      <Minus /> Sacar
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}

const stashFormSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre.").max(STASH_NAME_MAX, `Máximo ${STASH_NAME_MAX} caracteres.`),
  goal: z.string().trim(),
});
type StashForm = z.infer<typeof stashFormSchema>;

/** Crear o editar un apartado: nombre, color y meta opcional. */
function StashEditor({ stash, totalMinor = 0, onDone }: { stash?: Stash; totalMinor?: number; onDone: () => void }) {
  const dispatch = useAppDispatch();
  const stashes = useAppSelector(selectStashes);
  const active = useAppSelector(selectActiveStashes);
  const [color, setColor] = useState(stash?.color ?? nextColor(active.map((candidate) => candidate.color)));
  const [saving, setSaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StashForm>({ resolver: zodResolver(stashFormSchema), defaultValues: { name: stash?.name ?? "", goal: stash?.goalMinor ? minorToInput(stash.goalMinor) : "" } });

  const onSubmit = async (form: StashForm) => {
    const goalMinor = form.goal ? parseAmountMinor(form.goal) : undefined;
    if (goalMinor === null) {
      setError("goal", { message: "Escribe un monto válido o déjalo vacío." });
      return;
    }
    const next: Stash = { id: stash?.id ?? newId(), name: form.name, color, order: stash?.order ?? 0, archived: false, ...(goalMinor ? { goalMinor } : {}) };
    const issue = checkStash(next, stashes);
    if (issue) {
      setError(issue.field === "goalMinor" ? "goal" : issue.field === "name" ? "name" : "root", { message: issue.message });
      return;
    }
    setSaving(true);
    try {
      const saved = await dispatch(saveStash(next)).unwrap();
      toast.success(stash ? `Guardado: ${saved.name}.` : `Nuevo apartado: ${saved.name}.`);
      onDone();
    } catch {
      setSaving(false);
    }
  };

  const confirmArchive = () => {
    if (!stash) return;
    showDialog({
      type: "question",
      title: `¿Archivar ${stash.name}?`,
      message: "Deja de aparecer; sus movimientos se conservan. Solo se archivan apartados vacíos.",
      confirmText: "Archivar",
      cancelText: "No",
      onConfirm: () => {
        void dispatch(archiveStash(stash.id))
          .unwrap()
          .then(() => {
            toast.success(`Archivado: ${stash.name}.`);
            onDone();
          })
          .catch(() => undefined);
      },
    });
  };

  const prefix = stash?.id ?? "new";
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`stash-${prefix}-name`}>Nombre</Label>
        <Input id={`stash-${prefix}-name`} autoComplete="off" placeholder="Ahorros, Viaje, Emergencias…" aria-invalid={Boolean(errors.name)} className="rounded-xl" {...register("name")} />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`stash-${prefix}-goal`}>Meta (opcional)</Label>
        <Input id={`stash-${prefix}-goal`} inputMode="decimal" autoComplete="off" placeholder="20,000" aria-invalid={Boolean(errors.goal)} className="rounded-xl tabular-nums" {...filteredField(register("goal"), sanitizeAmountText)} />
        {errors.goal && <p className="text-xs text-destructive">{errors.goal.message}</p>}
      </div>
      <ColorPicker value={color} onChange={setColor} />
      {errors.root && <p className="text-xs text-destructive">{errors.root.message}</p>}
      <div className="flex items-center gap-2">
        {stash && (
          <Button type="button" size="sm" variant="ghost" className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={totalMinor !== 0} onClick={confirmArchive}>
            <Archive /> Archivar
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" className="ml-auto rounded-full" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" className="rounded-full" disabled={saving}>
          {stash ? "Guardar" : "Crear"}
        </Button>
      </div>
    </form>
  );
}
