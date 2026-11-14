"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaFooter, CredenzaHeader, CredenzaTitle } from "@/components/ui/responsive-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { filteredField, sanitizeAmountText, sanitizeDigits } from "@/utils/numericInput";
import { ACCOUNT_KIND_LABELS } from "../../domain/accounts";
import { minorToInput, parseAmountMinor } from "../../domain/money";
import { FREQUENCIES, FREQUENCY_LABELS, REMIND_DAYS_MAX, SCHEDULE_LABEL_MAX } from "../../domain/schedules";
import type { ScheduledPayment } from "../../domain/types";
import { selectAccounts, selectActiveEnvelopes } from "../../selector";

const schema = z.object({
  label: z.string().trim().min(1, "Ponle un nombre.").max(SCHEDULE_LABEL_MAX, `Máximo ${SCHEDULE_LABEL_MAX} caracteres.`),
  amount: z.string().refine((value) => parseAmountMinor(value) !== null, "Escribe un monto mayor que cero."),
  variable: z.boolean(),
  envelopeId: z.string().min(1, "Elige de qué sobre sale."),
  accountId: z.string().min(1, "Elige con qué se paga."),
  frequency: z.enum(["weekly", "biweekly", "monthly", "bimonthly", "quarterly", "semiannual", "yearly"]),
  nextDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la próxima fecha."),
  subscription: z.boolean(),
  remindDaysBefore: z.string().refine((value) => value !== "" && Number(value) <= REMIND_DAYS_MAX, `De 0 a ${REMIND_DAYS_MAX} días.`),
});
type ScheduleForm = z.infer<typeof schema>;

interface ScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** El pago a editar o los valores propuestos de uno nuevo. */
  schedule: ScheduledPayment | null;
  isNew: boolean;
  onSave: (schedule: ScheduledPayment) => Promise<boolean>;
}

/** Crear o editar un pago programado. */
export function ScheduleDialog({ open, onOpenChange, schedule, isNew, onSave }: ScheduleDialogProps) {
  return (
    <Credenza open={open} onOpenChange={onOpenChange}>
      <CredenzaContent className="sm:max-w-lg">{open && schedule && <ScheduleFormBody schedule={schedule} isNew={isNew} onSave={onSave} onClose={() => onOpenChange(false)} />}</CredenzaContent>
    </Credenza>
  );
}

function ScheduleFormBody({ schedule, isNew, onSave, onClose }: { schedule: ScheduledPayment; isNew: boolean; onSave: ScheduleDialogProps["onSave"]; onClose: () => void }) {
  const accounts = useAppSelector(selectAccounts).filter((account) => !account.archived);
  const envelopes = useAppSelector(selectActiveEnvelopes);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      label: schedule.label,
      amount: schedule.amountMinor ? minorToInput(schedule.amountMinor) : "",
      variable: schedule.variable,
      envelopeId: schedule.envelopeId,
      accountId: schedule.accountId,
      frequency: schedule.frequency,
      nextDate: schedule.nextDate,
      subscription: schedule.subscription,
      remindDaysBefore: String(schedule.remindDaysBefore),
    },
  });

  const submit = async (form: ScheduleForm) => {
    const saved = await onSave({
      ...schedule,
      label: form.label.trim(),
      amountMinor: parseAmountMinor(form.amount) ?? 0,
      variable: form.variable,
      envelopeId: form.envelopeId,
      accountId: form.accountId,
      frequency: form.frequency,
      nextDate: form.nextDate,
      subscription: form.subscription,
      remindDaysBefore: Number(form.remindDaysBefore),
    });
    if (saved) onClose();
  };

  const field = "h-10 rounded-lg";
  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-4">
      <CredenzaHeader>
        <CredenzaTitle>{isNew ? "Nuevo pago programado" : `Editar ${schedule.label}`}</CredenzaTitle>
        <CredenzaDescription>No se registra solo: cuando llegue la fecha aparece en “Por confirmar”.</CredenzaDescription>
      </CredenzaHeader>
      <div className="grid gap-3 px-4 sm:grid-cols-2 lg:px-0">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="schedule-label" className="text-xs text-muted-foreground">
            Nombre
          </Label>
          <Input id="schedule-label" placeholder="Renta, Luz, Netflix…" aria-invalid={Boolean(errors.label)} className={field} {...register("label")} />
          {errors.label && <p className="text-xs text-destructive">{errors.label.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="schedule-amount" className="text-xs text-muted-foreground">
            Monto
          </Label>
          <Input id="schedule-amount" inputMode="decimal" placeholder="0.00" aria-invalid={Boolean(errors.amount)} className={`${field} tabular-nums`} {...filteredField(register("amount"), sanitizeAmountText)} />
          {errors.amount && <p className="text-xs text-destructive">{errors.amount.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="schedule-date" className="text-xs text-muted-foreground">
            Próxima fecha
          </Label>
          <Input id="schedule-date" type="date" aria-invalid={Boolean(errors.nextDate)} className={field} {...register("nextDate")} />
          {errors.nextDate && <p className="text-xs text-destructive">{errors.nextDate.message}</p>}
        </div>
        <Controller
          control={control}
          name="frequency"
          render={({ field: select }) => (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Se repite</Label>
              <Select value={select.value} onValueChange={select.onChange}>
                <SelectTrigger className="w-full rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIES.map((frequency) => (
                    <SelectItem key={frequency} value={frequency}>
                      {FREQUENCY_LABELS[frequency]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <div className="space-y-1.5">
          <Label htmlFor="schedule-remind" className="text-xs text-muted-foreground">
            Avisar días antes
          </Label>
          <Input id="schedule-remind" inputMode="numeric" aria-invalid={Boolean(errors.remindDaysBefore)} className={field} {...filteredField(register("remindDaysBefore"), (text) => sanitizeDigits(text, 2))} />
          {errors.remindDaysBefore && <p className="text-xs text-destructive">{errors.remindDaysBefore.message}</p>}
        </div>
        <Controller
          control={control}
          name="envelopeId"
          render={({ field: select }) => (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Sale del sobre</Label>
              <Select value={select.value} onValueChange={select.onChange}>
                <SelectTrigger className="w-full rounded-lg" aria-invalid={Boolean(errors.envelopeId)}>
                  <SelectValue placeholder="Elige un sobre" />
                </SelectTrigger>
                <SelectContent>
                  {envelopes.map((envelope) => (
                    <SelectItem key={envelope.id} value={envelope.id}>
                      {envelope.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.envelopeId && <p className="text-xs text-destructive">{errors.envelopeId.message}</p>}
            </div>
          )}
        />
        <Controller
          control={control}
          name="accountId"
          render={({ field: select }) => (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Se paga con</Label>
              <Select value={select.value} onValueChange={select.onChange}>
                <SelectTrigger className="w-full rounded-lg" aria-invalid={Boolean(errors.accountId)}>
                  <SelectValue placeholder="Elige una cuenta" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name} · {ACCOUNT_KIND_LABELS[account.kind].toLocaleLowerCase("es")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.accountId && <p className="text-xs text-destructive">{errors.accountId.message}</p>}
            </div>
          )}
        />
        <Controller
          control={control}
          name="variable"
          render={({ field: toggle }) => (
            <label className="flex items-center justify-between gap-3 rounded-lg bg-fill px-3 py-2.5 text-sm sm:col-span-2">
              <span>
                <span className="block font-medium">El monto cambia</span>
                <span className="block text-xs text-muted-foreground">Luz, agua, gas: al confirmar escribes el real.</span>
              </span>
              <Switch checked={toggle.value} onCheckedChange={toggle.onChange} />
            </label>
          )}
        />
        <Controller
          control={control}
          name="subscription"
          render={({ field: toggle }) => (
            <label className="flex items-center justify-between gap-3 rounded-lg bg-fill px-3 py-2.5 text-sm sm:col-span-2">
              <span>
                <span className="block font-medium">Es una suscripción</span>
                <span className="block text-xs text-muted-foreground">Streaming, gimnasio, apps: se suman aparte para ver cuánto pagas al mes.</span>
              </span>
              <Switch checked={toggle.value} onCheckedChange={toggle.onChange} />
            </label>
          )}
        />
      </div>
      <CredenzaFooter>
        <Button type="button" variant="ghost" className="rounded-lg" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" className="rounded-lg" disabled={isSubmitting}>
          Guardar
        </Button>
      </CredenzaFooter>
    </form>
  );
}
