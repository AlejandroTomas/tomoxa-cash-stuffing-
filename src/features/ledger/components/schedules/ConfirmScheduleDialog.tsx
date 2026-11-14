"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaFooter, CredenzaHeader, CredenzaTitle } from "@/components/ui/responsive-dialog";
import { filteredField, sanitizeAmountText } from "@/utils/numericInput";
import { minorToInput, parseAmountMinor } from "../../domain/money";
import type { ScheduledPayment } from "../../domain/types";

const schema = z.object({
  amount: z.string().refine((value) => parseAmountMinor(value) !== null, "Escribe un monto mayor que cero."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha."),
});
type ConfirmForm = z.infer<typeof schema>;

interface ConfirmScheduleDialogProps {
  schedule: ScheduledPayment | null;
  today: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payment: { amountMinor: number; date: string }) => Promise<boolean>;
}

/** Confirmar un pago programado: el monto real (si varía) y el día en que se pagó. */
export function ConfirmScheduleDialog({ schedule, today, onOpenChange, onConfirm }: ConfirmScheduleDialogProps) {
  return (
    <Credenza open={schedule !== null} onOpenChange={onOpenChange}>
      <CredenzaContent className="sm:max-w-sm">{schedule && <Body schedule={schedule} today={today} onConfirm={onConfirm} onClose={() => onOpenChange(false)} />}</CredenzaContent>
    </Credenza>
  );
}

function Body({ schedule, today, onConfirm, onClose }: { schedule: ScheduledPayment; today: string; onConfirm: ConfirmScheduleDialogProps["onConfirm"]; onClose: () => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ConfirmForm>({ resolver: zodResolver(schema), defaultValues: { amount: minorToInput(schedule.amountMinor), date: schedule.nextDate < today ? schedule.nextDate : today } });

  const submit = async (form: ConfirmForm) => {
    if (await onConfirm({ amountMinor: parseAmountMinor(form.amount) ?? 0, date: form.date })) onClose();
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-4">
      <CredenzaHeader>
        <CredenzaTitle>Confirmar {schedule.label}</CredenzaTitle>
        <CredenzaDescription>Se registra el gasto y el pago pasa a su siguiente fecha.</CredenzaDescription>
      </CredenzaHeader>
      <div className="grid grid-cols-2 gap-3 px-4 lg:px-0">
        <div className="space-y-1.5">
          <Label htmlFor="confirm-amount" className="text-xs text-muted-foreground">
            Monto {schedule.variable ? "real" : ""}
          </Label>
          <Input id="confirm-amount" inputMode="decimal" autoFocus={schedule.variable} aria-invalid={Boolean(errors.amount)} className="h-10 rounded-lg tabular-nums" {...filteredField(register("amount"), sanitizeAmountText)} />
          {errors.amount && <p className="text-xs text-destructive">{errors.amount.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-date" className="text-xs text-muted-foreground">
            Se pagó el
          </Label>
          <Input id="confirm-date" type="date" max={today} aria-invalid={Boolean(errors.date)} className="h-10 rounded-lg" {...register("date")} />
          {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
        </div>
      </div>
      <CredenzaFooter>
        <Button type="button" variant="ghost" className="rounded-lg" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" className="rounded-lg" disabled={isSubmitting}>
          Registrar pago
        </Button>
      </CredenzaFooter>
    </form>
  );
}
