"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { Amount } from "@/components/figures/Amount";
import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaFooter, CredenzaHeader, CredenzaTitle } from "@/components/ui/responsive-dialog";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { newId } from "@/utils/newId";
import { filteredField, sanitizeAmountText } from "@/utils/numericInput";
import { BUDGET_PERIOD_ADJECTIVES, BUDGET_PERIOD_CURRENT, BUDGET_PERIOD_LABELS, BUDGET_PERIODS, budgetRange, rangeLabel, spendingByCategory } from "../../domain/budget";
import { CATEGORY_ICONS, CATEGORY_NAME_MAX, checkCategory } from "../../domain/categories";
import { formatMinor, minorToInput, parseAmountMinor } from "../../domain/money";
import { nextColor } from "../../domain/palette";
import type { BudgetPeriod, Category, CategoryIcon } from "../../domain/types";
import { saveCategory, setCategoryArchived } from "../../ledgerSlice";
import { selectAccounts, selectActiveCategories, selectBalances, selectBudgetStatuses, selectCategories, selectLedgerSettings, selectMovements } from "../../selector";
import { BudgetBar, methodLine } from "../shared/budgetVisuals";
import { ColorPicker } from "../shared/ColorPicker";
import { CATEGORY_ICON_COMPONENTS, CategoryBadge } from "../shared/visuals";

type Tab = "active" | "archived";

/** Categorías: en qué gastas y el tope de cada una (solo una métrica: no aparta dinero). */
export function CategoriesPage() {
  const today = useToday();
  const [tab, setTab] = useState<Tab>("active");
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const dispatch = useAppDispatch();
  const categories = useAppSelector(selectCategories);
  const active = useAppSelector(selectActiveCategories);
  const budgets = useAppSelector((state) => selectBudgetStatuses(state, today));
  const movements = useAppSelector(selectMovements);
  const accounts = useAppSelector(selectAccounts);
  const balances = useAppSelector(selectBalances);
  const settings = useAppSelector(selectLedgerSettings);
  const archived = categories.filter((category) => category.archived);
  const week = budgetRange(today, "week", settings.weekStartsOn);
  const weekSpending = useMemo(() => spendingByCategory(movements, balances.reversed, accounts, week.start, week.end), [movements, balances.reversed, accounts, week.start, week.end]);
  const totalWeekly = active.reduce((sum, category) => sum + (category.budget?.period === "week" ? category.budget.amountMinor : 0), 0);

  const restore = (category: Category) => {
    void dispatch(setCategoryArchived({ categoryId: category.id, archived: false }))
      .unwrap()
      .then(() => toast.success(`${category.name} está activa otra vez.`))
      .catch(() => undefined);
  };

  return (
    <Page>
      <PageHeader
        crumbs={["Dinero"]}
        title="Categorías y topes"
        description="En qué gastas y cuánto quieres gastar como máximo. El tope solo mide: no aparta dinero ni bloquea nada."
        actions={
          <Button className="rounded-lg" onClick={() => setEditing("new")}>
            <Plus /> Nueva categoría
          </Button>
        }
        tabs={
          archived.length > 0 ? (
            <SegmentedControl
              label="Categorías"
              value={tab}
              onChange={setTab}
              options={[
                { value: "active", label: "Activas" },
                { value: "archived", label: `Archivadas (${archived.length})` },
              ]}
            />
          ) : undefined
        }
      />

      {tab === "active" && totalWeekly > 0 && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-card px-5 py-4 shadow-card">
          <span className="text-sm text-muted-foreground">Tus topes de la semana suman</span>
          <Amount minor={totalWeekly} size="lg" tone="marca" />
          <span className="text-sm text-muted-foreground">({rangeLabel(week)})</span>
        </div>
      )}

      {tab === "active" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {active.map((category) => {
            const status = budgets.find((candidate) => candidate.category.id === category.id);
            const spent = weekSpending.get(category.id);
            return (
              <Card key={category.id}>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <CategoryBadge color={category.color} icon={category.icon} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{category.name}</p>
                      <p className="text-xs text-muted-foreground">{category.budget ? `Tope ${BUDGET_PERIOD_ADJECTIVES[category.budget.period]}: ${formatMinor(category.budget.amountMinor)}` : "Sin tope"}</p>
                    </div>
                    <Button size="icon-sm" variant="ghost" className="rounded-full" aria-label={`Editar ${category.name}`} onClick={() => setEditing(category)}>
                      <Pencil />
                    </Button>
                  </div>
                  {status ? (
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <Amount minor={status.spentMinor} size="md" tone={status.remainingMinor < 0 ? "danger" : "default"} />
                        <span className={cn("text-xs font-medium", status.remainingMinor < 0 ? "text-destructive" : "text-muted-foreground")}>
                          {status.remainingMinor < 0 ? `Te pasaste ${formatMinor(-status.remainingMinor)}` : `Quedan ${formatMinor(status.remainingMinor)}`}
                        </span>
                      </div>
                      <BudgetBar ratio={status.ratio} />
                      <p className="truncate text-xs text-muted-foreground">
                        {BUDGET_PERIOD_CURRENT[status.budget.period]}
                        {methodLine(status.byMethod) && ` · ${methodLine(status.byMethod)}`}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Esta semana: {spent ? `${formatMinor(spent.spentMinor)} · ${methodLine(spent.byMethod)}` : "sin gastos"}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="max-w-2xl">
          <CardContent>
            <ul className="divide-y divide-divider">
              {archived.map((category) => (
                <li key={category.id} className="flex items-center gap-3 py-2.5">
                  <CategoryBadge color={category.color} icon={category.icon} size="sm" />
                  <span className="flex-1 truncate text-sm font-medium">{category.name}</span>
                  <Button size="sm" variant="outline" className="rounded-lg" onClick={() => restore(category)}>
                    <ArchiveRestore /> Reactivar
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Credenza open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <CredenzaContent className="sm:max-w-md">{editing !== null && <CategoryEditor category={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />}</CredenzaContent>
      </Credenza>
    </Page>
  );
}

const categoryFormSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre.").max(CATEGORY_NAME_MAX, `Máximo ${CATEGORY_NAME_MAX} caracteres.`),
  budget: z.string().trim(),
  period: z.enum(["week", "fortnight", "month"]),
});
type CategoryForm = z.infer<typeof categoryFormSchema>;

/** Crear o editar una categoría: nombre, ícono, color y tope opcional por periodo. */
function CategoryEditor({ category, onDone }: { category?: Category; onDone: () => void }) {
  const dispatch = useAppDispatch();
  const categories = useAppSelector(selectCategories);
  const active = useAppSelector(selectActiveCategories);
  const [icon, setIcon] = useState<CategoryIcon>(category?.icon ?? "tag");
  const [color, setColor] = useState(category?.color ?? nextColor(active.map((candidate) => candidate.color)));
  const [saving, setSaving] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<CategoryForm>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: category?.name ?? "", budget: category?.budget ? minorToInput(category.budget.amountMinor) : "", period: category?.budget?.period ?? "week" },
  });
  const period = useWatch({ control, name: "period" });

  const onSubmit = async (form: CategoryForm) => {
    const amountMinor = form.budget ? parseAmountMinor(form.budget) : null;
    if (form.budget && amountMinor === null) {
      setError("budget", { message: "Escribe un monto válido o déjalo vacío." });
      return;
    }
    const next: Category = { id: category?.id ?? newId(), name: form.name, color, icon, order: category?.order ?? 0, archived: category?.archived ?? false, ...(amountMinor ? { budget: { amountMinor, period: form.period } } : {}) };
    const issue = checkCategory(next, categories);
    if (issue) {
      setError(issue.field === "name" ? "name" : issue.field === "budget" ? "budget" : "root", { message: issue.message });
      return;
    }
    setSaving(true);
    try {
      const saved = await dispatch(saveCategory(next)).unwrap();
      toast.success(category ? `Guardado: ${saved.name}.` : `Nueva categoría: ${saved.name}.`);
      onDone();
    } catch {
      setSaving(false);
    }
  };

  const archive = () => {
    if (!category) return;
    void dispatch(setCategoryArchived({ categoryId: category.id, archived: true }))
      .unwrap()
      .then(() => {
        toast.success(`Archivada: ${category.name}. Sus gastos se conservan.`);
        onDone();
      })
      .catch(() => undefined);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <CredenzaHeader>
        <CredenzaTitle className="flex items-center gap-2.5">
          <CategoryBadge color={color} icon={icon} size="sm" /> {category ? "Editar categoría" : "Nueva categoría"}
        </CredenzaTitle>
        <CredenzaDescription>El tope es lo máximo que quieres gastar por periodo, con cualquier forma de pago.</CredenzaDescription>
      </CredenzaHeader>
      <div className="space-y-1.5">
        <Label htmlFor="category-name">Nombre</Label>
        <Input id="category-name" autoComplete="off" placeholder="Transporte, Despensa, Salidas…" aria-invalid={Boolean(errors.name)} className="h-11 rounded-xl" {...register("name")} />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="category-budget">Tope (opcional)</Label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true">
              $
            </span>
            <Input id="category-budget" inputMode="decimal" autoComplete="off" placeholder="1,000" aria-invalid={Boolean(errors.budget)} className="h-11 rounded-xl pl-7 tabular-nums" {...filteredField(register("budget"), sanitizeAmountText)} />
          </div>
          <SegmentedControl label="Periodo del tope" size="sm" className="self-center" value={period} onChange={(value: BudgetPeriod) => setValue("period", value)} options={BUDGET_PERIODS.map((value) => ({ value, label: `Por ${BUDGET_PERIOD_LABELS[value]}` }))} />
        </div>
        {errors.budget && <p className="text-xs text-destructive">{errors.budget.message}</p>}
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Ícono</p>
        <div role="radiogroup" aria-label="Ícono" className="grid grid-cols-6 gap-2 sm:grid-cols-10">
          {CATEGORY_ICONS.map((option) => {
            const Icon = CATEGORY_ICON_COMPONENTS[option.icon];
            const checked = option.icon === icon;
            return (
              <button
                key={option.icon}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={option.label}
                title={option.label}
                onClick={() => setIcon(option.icon)}
                className={cn("grid aspect-square place-items-center rounded-lg border outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50", checked ? "border-foreground bg-primary/15" : "border-border hover:bg-fill")}
              >
                <Icon className="size-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Color</p>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      {errors.root && <p className="text-xs text-destructive">{errors.root.message}</p>}
      <CredenzaFooter className="gap-2 px-0">
        {category && !category.archived && (
          <Button type="button" variant="ghost" className="mr-auto text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={archive}>
            <Archive /> Archivar
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {category ? "Guardar" : "Crear"}
        </Button>
      </CredenzaFooter>
    </form>
  );
}
