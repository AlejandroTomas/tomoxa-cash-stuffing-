"use client";

import { useMemo, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { saveLedgerSettings } from "../../ledgerSlice";
import { selectAccounts, selectLedgerSettings } from "../../selector";
import { WEEKDAYS } from "../format";
import { newId } from "@/utils/newId";

const incomeFormSchema = z.object({
  incomes: z.array(
    z.object({
      id: z.string(),
      label: z.string().trim().min(1, "Ponle un nombre.").max(40, "Máximo 40 caracteres."),
      weekday: z.string(),
      accountId: z.string().min(1, "Elige una cuenta."),
    }),
  ),
});
type IncomeForm = z.infer<typeof incomeFormSchema>;

/** Ingresos recurrentes: se proponen al registrar un ingreso ese día; no se registran solos. */
export function IncomeSettings() {
  const dispatch = useAppDispatch();
  const settings = useAppSelector(selectLedgerSettings);
  const accounts = useAppSelector(selectAccounts);
  const money = useMemo(() => accounts.filter((account) => !account.archived && account.kind !== "credit"), [accounts]);
  const [saving, setSaving] = useState(false);
  const toForm = (incomes: typeof settings.recurringIncome): IncomeForm => ({ incomes: incomes.map((income) => ({ ...income, weekday: String(income.weekday) })) });
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<IncomeForm>({ resolver: zodResolver(incomeFormSchema), defaultValues: toForm(settings.recurringIncome) });
  const { fields, append, remove } = useFieldArray({ control, name: "incomes" });

  const onSubmit = async (form: IncomeForm) => {
    setSaving(true);
    try {
      const saved = await dispatch(
        saveLedgerSettings({ ...settings, recurringIncome: form.incomes.map((income) => ({ ...income, weekday: Number(income.weekday) })) }),
      ).unwrap();
      reset(toForm(saved.recurringIncome));
      toast.success("Ingresos guardados.");
    } catch {
      // El middleware ya mostró el error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
      <div>
        <h3 className="text-sm font-medium text-muted-foreground">Ingresos recurrentes</h3>
        <p className="text-xs text-muted-foreground">Se proponen al registrar un ingreso ese día; no se registran solos.</p>
      </div>
      <ul className="space-y-3">
        {fields.map((field, index) => {
          const error = errors.incomes?.[index];
          return (
            <li key={field.id} className="space-y-2 rounded-xl bg-background p-3">
              <div className="flex items-center gap-2">
                <Label htmlFor={`income-${index}-label`} className="sr-only">
                  Nombre
                </Label>
                <Input id={`income-${index}-label`} placeholder="Nómina" aria-invalid={Boolean(error?.label)} className="rounded-lg" {...register(`incomes.${index}.label`)} />
                <Button type="button" variant="ghost" size="icon" aria-label={`Quitar ingreso ${index + 1}`} onClick={() => remove(index)} className="shrink-0 rounded-lg">
                  <Trash2 />
                </Button>
              </div>
              {error?.label && <p className="text-xs text-destructive">{error.label.message}</p>}
              <div className="grid grid-cols-2 gap-2">
                <Controller
                  control={control}
                  name={`incomes.${index}.weekday`}
                  render={({ field: select }) => (
                    <Select value={select.value} onValueChange={select.onChange}>
                      <SelectTrigger aria-label="Día" className="w-full rounded-lg">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WEEKDAYS.map((day, value) => (
                          <SelectItem key={day} value={String(value)}>
                            {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <Controller
                  control={control}
                  name={`incomes.${index}.accountId`}
                  render={({ field: select }) => (
                    <Select value={select.value} onValueChange={select.onChange}>
                      <SelectTrigger aria-label="Cuenta" aria-invalid={Boolean(error?.accountId)} className="w-full rounded-lg">
                        <SelectValue placeholder="Cuenta" />
                      </SelectTrigger>
                      <SelectContent>
                        {money.map((account) => (
                          <SelectItem key={account.id} value={account.id}>
                            {account.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="ghost" className="rounded-lg" onClick={() => append({ id: newId(), label: "", weekday: "5", accountId: money[0]?.id ?? "" })}>
          <Plus /> Agregar
        </Button>
        <Button type="submit" size="sm" variant="outline" className="ml-auto rounded-lg" disabled={!isDirty || saving}>
          Guardar
        </Button>
      </div>
    </form>
  );
}

