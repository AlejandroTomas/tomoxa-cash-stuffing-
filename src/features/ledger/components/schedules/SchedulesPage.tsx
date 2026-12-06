"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, CalendarClock, Pencil, Plus, Repeat, SkipForward, Sparkles, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { OverflowMenu } from "@/components/shell/OverflowMenu";
import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { showDialog } from "@/utils/dialogService";
import { formatMinor } from "../../domain/money";
import { FREQUENCY_LABELS, monthlyCost, newSchedule, type ScheduleStatus } from "../../domain/schedules";
import type { RecurringSuggestion } from "../../domain/subscriptions";
import type { ScheduledPayment } from "../../domain/types";
import { confirmSchedule, saveLedgerSettings, skipSchedule } from "../../ledgerSlice";
import { selectAccounts, selectActiveCategories, selectCategories, selectLedgerSettings, selectRecurringSuggestions, selectScheduleStatuses } from "../../selector";
import { formatDay } from "../format";
import { IncomeSettings } from "../settings/IncomeSettings";
import { ConfirmScheduleDialog } from "./ConfirmScheduleDialog";
import { ScheduleDialog } from "./ScheduleDialog";
import { newId } from "@/utils/newId";

type Tab = "payments" | "income";

function whenText({ daysLeft, schedule }: ScheduleStatus): string {
  if (daysLeft < 0) return `Tocaba el ${formatDay(schedule.nextDate)}`;
  if (daysLeft === 0) return "Hoy";
  if (daysLeft === 1) return "Mañana";
  return formatDay(schedule.nextDate);
}

/** Pagos que se repiten (renta, servicios, suscripciones) e ingresos recurrentes. */
export function SchedulesPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const params = useSearchParams();
  const today = useToday();
  const settings = useAppSelector(selectLedgerSettings);
  const accounts = useAppSelector(selectAccounts);
  const categories = useAppSelector(selectCategories);
  const activeCategories = useAppSelector(selectActiveCategories);
  const statuses = useAppSelector((state) => selectScheduleStatuses(state, today));
  const suggestions = useAppSelector((state) => selectRecurringSuggestions(state, today));
  const [tab, setTab] = useState<Tab>("payments");
  const defaultAccount = accounts.find((account) => !account.archived && account.kind === "debit")?.id ?? "";
  const blank = (defaults: Partial<ScheduledPayment> = {}) => ({ schedule: newSchedule(newId(), today, { accountId: defaultAccount, categoryId: activeCategories.find((category) => category.id === "cat-casa")?.id ?? activeCategories[0]?.id ?? "", ...defaults }), isNew: true });
  // /programados?nuevo=1 (desde la paleta ⌘K) llega con el formulario abierto.
  const [editing, setEditing] = useState<{ schedule: ScheduledPayment; isNew: boolean } | null>(() => (params.get("nuevo") === "1" ? blank() : null));
  const [confirming, setConfirming] = useState<ScheduledPayment | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const startNew = (defaults: Partial<ScheduledPayment> = {}) => setEditing(blank(defaults));

  // Se quita el parámetro para que recargar no vuelva a abrir el formulario.
  useEffect(() => {
    if (params.get("nuevo") === "1") router.replace("/programados");
  }, [params, router]);

  const name = (id: string) => accounts.find((account) => account.id === id)?.name ?? categories.find((category) => category.id === id)?.name ?? "—";
  const due = statuses.filter((status) => status.state === "due");
  const upcoming = statuses.filter((status) => status.state !== "due");
  const subscriptions = settings.scheduled.filter((schedule) => schedule.subscription);
  const subscriptionsMonthly = subscriptions.reduce((sum, schedule) => sum + monthlyCost(schedule), 0);
  const allMonthly = useMemo(() => settings.scheduled.reduce((sum, schedule) => sum + monthlyCost(schedule), 0), [settings.scheduled]);

  const saveSchedules = async (scheduled: ScheduledPayment[], done: string) => {
    try {
      await dispatch(saveLedgerSettings({ ...settings, scheduled })).unwrap();
      toast.success(done);
      return true;
    } catch {
      return false;
    }
  };

  const onSave = (schedule: ScheduledPayment) => {
    const exists = settings.scheduled.some((candidate) => candidate.id === schedule.id);
    return saveSchedules(exists ? settings.scheduled.map((candidate) => (candidate.id === schedule.id ? schedule : candidate)) : [...settings.scheduled, schedule], exists ? "Pago actualizado." : `${schedule.label} quedó programado.`);
  };

  const remove = (schedule: ScheduledPayment) =>
    showDialog({
      type: "warning",
      title: `¿Borrar ${schedule.label}?`,
      message: "Deja de aparecer en Por confirmar y en los avisos. Los pagos que ya registraste se quedan en el historial.",
      confirmText: "Borrar",
      cancelText: "Cancelar",
      onConfirm: () => void saveSchedules(settings.scheduled.filter((candidate) => candidate.id !== schedule.id), `${schedule.label} se borró.`),
    });

  const skip = async (schedule: ScheduledPayment) => {
    setBusy(schedule.id);
    try {
      await dispatch(skipSchedule(schedule.id)).unwrap();
      toast.success(`Omitiste ${schedule.label} esta vez.`);
    } catch {
      // El middleware ya mostró el error.
    } finally {
      setBusy(null);
    }
  };

  const confirm = async (payment: { amountMinor: number; date: string }) => {
    if (!confirming) return false;
    try {
      await dispatch(confirmSchedule({ scheduleId: confirming.id, ...payment })).unwrap();
      toast.success(`Registraste ${confirming.label}: ${formatMinor(payment.amountMinor)}.`);
      return true;
    } catch {
      return false;
    }
  };

  const fromSuggestion = (suggestion: RecurringSuggestion) =>
    startNew({ label: suggestion.label, amountMinor: suggestion.amountMinor, variable: suggestion.variable, frequency: suggestion.frequency, nextDate: suggestion.nextDate, categoryId: suggestion.categoryId, accountId: suggestion.accountId, subscription: suggestion.looksLikeSubscription });

  const scheduleLine = (schedule: ScheduledPayment) => `${FREQUENCY_LABELS[schedule.frequency]} · ${name(schedule.accountId)} · ${name(schedule.categoryId)}`;

  return (
    <Page>
      <PageHeader
        crumbs={["Dinero"]}
        title="Programados"
        description="Lo que pagas cada mes (o cada semana, o cada año) y tus suscripciones."
        actions={
          <Button className="rounded-lg" onClick={() => startNew()}>
            <Plus /> Nuevo pago
          </Button>
        }
        tabs={
          <SegmentedControl
            label="Vistas de programados"
            value={tab}
            onChange={setTab}
            options={[
              { value: "payments", label: "Pagos" },
              { value: "income", label: "Ingresos" },
            ]}
          />
        }
      />

      {tab === "income" ? (
        <Card className="max-w-2xl">
          <CardContent>
            <IncomeSettings />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex flex-col gap-4 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Por confirmar</CardTitle>
                <CardDescription>Ya llegó su fecha. Confírmalo cuando lo pagues u omítelo esta vez.</CardDescription>
              </CardHeader>
              <CardContent>
                {due.length === 0 ? (
                  <p className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                    <CalendarCheck className="size-4 text-success" aria-hidden="true" /> Nada pendiente.
                  </p>
                ) : (
                  <ul className="divide-y divide-divider">
                    {due.map((status) => (
                      <li key={status.schedule.id} className="flex flex-wrap items-center gap-3 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{status.schedule.label}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            <span className="font-medium text-warning">{whenText(status)}</span> · {scheduleLine(status.schedule)}
                          </span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {status.schedule.variable && "≈ "}
                          {formatMinor(status.schedule.amountMinor)}
                        </span>
                        <div className="flex gap-1.5">
                          <Button variant="ghost" size="sm" className="rounded-lg" disabled={busy !== null} onClick={() => void skip(status.schedule)}>
                            <SkipForward /> Omitir
                          </Button>
                          <Button size="sm" variant="outline" className="rounded-lg" disabled={busy !== null} onClick={() => setConfirming(status.schedule)}>
                            Confirmar
                          </Button>
                          <OverflowMenu
                            label={`Acciones de ${status.schedule.label}`}
                            actions={[
                              { label: "Editar", icon: Pencil, onSelect: () => setEditing({ schedule: status.schedule, isNew: false }) },
                              { label: "Borrar", icon: Trash2, onSelect: () => remove(status.schedule), destructive: true },
                            ]}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Próximos</CardTitle>
                <CardDescription>Todos tus pagos programados · ≈ {formatMinor(allMonthly)} al mes</CardDescription>
              </CardHeader>
              <CardContent>
                {settings.scheduled.length === 0 ? (
                  <EmptyState icon={Repeat} title="Sin pagos programados" text="Agrega la renta, los servicios o tus suscripciones para que te avisemos antes de cada uno." action={<Button onClick={() => startNew()}>Nuevo pago</Button>} />
                ) : upcoming.length === 0 ? (
                  <p className="py-3 text-sm text-muted-foreground">Todos están por confirmar.</p>
                ) : (
                  <ul className="divide-y divide-divider">
                    {upcoming.map((status) => (
                      <li key={status.schedule.id} className="flex items-center gap-3 py-2.5">
                        <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-sm font-medium">
                            <span className="truncate">{status.schedule.label}</span>
                            {status.schedule.subscription && <Badge variant="secondary" className="text-[0.6875rem]">Suscripción</Badge>}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            <span className={cn(status.state === "soon" && "font-medium text-foreground")}>{whenText(status)}</span> · {scheduleLine(status.schedule)}
                          </span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {status.schedule.variable && "≈ "}
                          {formatMinor(status.schedule.amountMinor)}
                        </span>
                        <OverflowMenu
                          label={`Acciones de ${status.schedule.label}`}
                          actions={[
                            { label: "Confirmar ahora", icon: CalendarCheck, onSelect: () => setConfirming(status.schedule) },
                            { label: "Editar", icon: Pencil, onSelect: () => setEditing({ schedule: status.schedule, isNew: false }) },
                            { label: "Omitir esta vez", icon: SkipForward, onSelect: () => void skip(status.schedule) },
                            { label: "Borrar", icon: Trash2, onSelect: () => remove(status.schedule), destructive: true },
                          ]}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Suscripciones</CardTitle>
                <CardDescription>Lo que pagas por estar suscrito</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="rounded-xl bg-background p-3">
                  <p className="text-xs text-muted-foreground">Al mes</p>
                  <p className="text-2xl font-semibold tabular-nums">{formatMinor(subscriptionsMonthly)}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">≈ {formatMinor(subscriptionsMonthly * 12)} al año</p>
                </div>
                {subscriptions.length > 0 ? (
                  <ul className="divide-y divide-divider text-sm">
                    {subscriptions.map((schedule) => (
                      <li key={schedule.id} className="flex items-center gap-2 py-2">
                        <span className="flex-1 truncate">{schedule.label}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{formatMinor(monthlyCost(schedule))}/mes</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Marca un pago como suscripción para verlo aquí.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" /> Detectados en tu historial
                </CardTitle>
                <CardDescription>Gastos que se repiten y aún no están programados.</CardDescription>
              </CardHeader>
              <CardContent>
                {suggestions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nada nuevo por ahora.</p>
                ) : (
                  <ul className="divide-y divide-divider">
                    {suggestions.slice(0, 8).map((suggestion) => (
                      <li key={suggestion.key} className="flex items-center gap-3 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{suggestion.label}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {FREQUENCY_LABELS[suggestion.frequency]} · {suggestion.count} veces · {suggestion.variable ? "≈ " : ""}
                            {formatMinor(suggestion.amountMinor)}
                          </span>
                        </span>
                        <Button size="sm" variant="outline" className="rounded-lg" onClick={() => fromSuggestion(suggestion)}>
                          Programar
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <ScheduleDialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} schedule={editing?.schedule ?? null} isNew={editing?.isNew ?? true} onSave={onSave} />
      <ConfirmScheduleDialog schedule={confirming} today={today} onOpenChange={(open) => !open && setConfirming(null)} onConfirm={confirm} />
    </Page>
  );
}
