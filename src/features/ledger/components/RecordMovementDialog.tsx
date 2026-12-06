"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ChevronDown, Info, Plus, Split, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaFooter, CredenzaHeader, CredenzaTitle } from "@/components/ui/responsive-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { parseLocalDate } from "@/utils/localDate";
import { filteredField, sanitizeAmountText } from "@/utils/numericInput";
import { BUDGET_PERIOD_CURRENT } from "../domain/budget";
import { incomesDueOn } from "../domain/cards";
import { INSTALLMENT_OPTIONS, installmentAmount, installmentCutoffs } from "../domain/installments";
import { formatMinor, minorToInput, parseAmountMinor } from "../domain/money";
import { draftFromForm, formFieldOf, movementFormSchema, RECORD_KINDS, type MovementForm, type RecordKind } from "../domain/movementForm";
import type { Account, Movement } from "../domain/types";
import { checkMovements } from "../domain/validation";
import { recordMovement, recordSplitExpense } from "../ledgerSlice";
import {
  selectAccountPositions,
  selectAccounts,
  selectActiveAccounts,
  selectActiveCategories,
  selectActiveStashes,
  selectBalances,
  selectBudgetStatuses,
  selectCardSummaries,
  selectCategories,
  selectLedgerSettings,
  selectMovements,
  selectStashes,
} from "../selector";
import { dueText, formatDay } from "./format";
import { ChoiceTiles, Pills, type Choice } from "./shared/ChoiceTiles";
import { AccountBadge, CategoryBadge } from "./shared/visuals";

export interface RecordDefaults {
  kind?: RecordKind;
  categoryId?: string;
  accountId?: string;
  /** Tarjeta a pagar o cuenta destino. */
  toAccountId?: string;
  stashId?: string;
  amountMinor?: number;
}

interface RecordMovementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaults?: RecordDefaults;
  /** Después de guardar (el diálogo ya se cerró). */
  onRecorded?: (movement: Movement) => void;
}

const TITLES: Record<RecordKind, string> = {
  expense: "Registrar gasto",
  income: "Registrar ingreso",
  transfer: "Retiro o depósito",
  cardPayment: "Pagar tarjeta",
  setAside: "Apartar dinero",
  release: "Sacar de un apartado",
};

/** Registrar un gasto, ingreso, retiro/depósito, pago de tarjeta o apartado. En el teléfono es una hoja inferior. */
export function RecordMovementDialog({ open, onOpenChange, ...props }: RecordMovementDialogProps) {
  return (
    <Credenza open={open} onOpenChange={onOpenChange}>
      <CredenzaContent
        className="sm:max-w-lg lg:right-[3%] lg:left-auto lg:max-h-[92dvh] lg:translate-x-0 lg:overflow-y-auto"
        // Al abrir, el foco va al monto (no al primer botón). En el iPhone el teclado ya
        // lo abrió `primeKeyboard` en el toque; aquí solo pasa a este campo. Sin mover la
        // página: la hoja todavía viene subiendo.
        onOpenAutoFocus={(event) => {
          const amount = document.getElementById("record-amount");
          if (!amount) return;
          event.preventDefault();
          amount.focus({ preventScroll: true });
        }}
      >
        {/* Se vuelve a montar al abrir: arranca limpio con los valores por defecto. */}
        {open && <RecordMovementForm {...props} onClose={() => onOpenChange(false)} />}
      </CredenzaContent>
    </Credenza>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}

function Hint({ tone = "info", children }: { tone?: "info" | "warning" | "danger"; children: ReactNode }) {
  const Icon = tone === "info" ? Info : AlertTriangle;
  return (
    <p className={cn("flex items-start gap-1.5 text-xs leading-snug", tone === "danger" ? "text-destructive" : tone === "warning" ? "text-warning" : "text-muted-foreground")}>
      <Icon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function RecordMovementForm({ defaults, onRecorded, onClose }: Omit<RecordMovementDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const dispatch = useAppDispatch();
  const today = useToday();
  const accounts = useAppSelector(selectAccounts);
  const active = useAppSelector(selectActiveAccounts);
  const categories = useAppSelector(selectCategories);
  const activeCategories = useAppSelector(selectActiveCategories);
  const stashes = useAppSelector(selectStashes);
  const activeStashes = useAppSelector(selectActiveStashes);
  const movements = useAppSelector(selectMovements);
  const balances = useAppSelector(selectBalances);
  const settings = useAppSelector(selectLedgerSettings);
  const positions = useAppSelector((state) => selectAccountPositions(state, today));
  const cards = useAppSelector((state) => selectCardSummaries(state, today));
  const budgets = useAppSelector((state) => selectBudgetStatuses(state, today));
  const [saving, setSaving] = useState(false);
  const [more, setMore] = useState(false);

  const money = useMemo(() => active.filter((account) => account.kind !== "credit"), [active]);
  const credit = useMemo(() => active.filter((account) => account.kind === "credit"), [active]);
  const freeOf = (id: string) => positions.find((position) => position.account.id === id)?.freeMinor ?? 0;
  const kindOf = (id: string) => accounts.find((account) => account.id === id)?.kind;

  const startKind = defaults?.kind ?? "expense";
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<MovementForm>({
    resolver: zodResolver(movementFormSchema),
    defaultValues: {
      kind: startKind,
      amount: defaults?.amountMinor ? minorToInput(defaults.amountMinor) : "",
      concept: "",
      date: today,
      accountId: defaults?.accountId ?? (startKind === "transfer" ? (money.find((account) => account.kind === "debit")?.id ?? "") : startKind === "cardPayment" ? (money.find((account) => account.kind === "debit")?.id ?? money[0]?.id ?? "") : (money[0]?.id ?? "")),
      toAccountId: defaults?.toAccountId ?? (startKind === "cardPayment" ? (credit[0]?.id ?? "") : startKind === "transfer" ? (money.find((account) => account.kind === "cash")?.id ?? "") : ""),
      categoryId: defaults?.categoryId ?? "",
      stashId: defaults?.stashId ?? (startKind === "setAside" || startKind === "release" ? (activeStashes[0]?.id ?? "") : ""),
      installments: "1",
      splits: [],
    },
  });
  const [kind, amount, date, accountId, toAccountId, categoryId, stashId, installments, splits] = useWatch({
    control,
    name: ["kind", "amount", "date", "accountId", "toAccountId", "categoryId", "stashId", "installments", "splits"],
  });
  const splitFields = useFieldArray({ control, name: "splits" });
  const isSplit = kind === "expense" && splits.length > 1;
  const amountMinor = parseAmountMinor(amount) ?? 0;

  /** Al cambiar de tipo, las cuentas se acomodan a lo que ese tipo admite. */
  const changeKind = (next: RecordKind) => {
    setValue("kind", next);
    splitFields.replace([]);
    setValue("installments", "1");
    const isMoney = (id: string) => money.some((account) => account.id === id);
    const debit = money.find((account) => account.kind === "debit") ?? money[0];
    const cash = money.find((account) => account.kind === "cash") ?? money[0];
    if (next === "transfer") {
      setValue("accountId", debit?.id ?? "");
      setValue("toAccountId", cash && cash.id !== debit?.id ? cash.id : (money.find((account) => account.id !== debit?.id)?.id ?? ""));
    } else if (next === "cardPayment") {
      setValue("accountId", debit?.id ?? "");
      setValue("toAccountId", credit.some((account) => account.id === toAccountId) ? toAccountId : (credit[0]?.id ?? ""));
    } else if (next !== "expense" && !isMoney(accountId)) setValue("accountId", money[0]?.id ?? "");
    if ((next === "setAside" || next === "release") && !stashId) setValue("stashId", activeStashes[0]?.id ?? "");
    if (next === "expense") setValue("stashId", "");
  };

  const payingCard = kind === "expense" && !isSplit ? cards.find((summary) => summary.account.id === accountId) : undefined;
  const months = payingCard ? Number(installments) || 1 : 1;
  const splitSum = splits.reduce((sum, split) => sum + (parseAmountMinor(split.amount) ?? 0), 0);
  const budget = budgets.find((status) => status.category.id === categoryId);
  const card = cards.find((summary) => summary.account.id === toAccountId);
  const weekday = useMemo(() => {
    try {
      return parseLocalDate(date).getDay();
    } catch {
      return -1;
    }
  }, [date]);
  const dueIncomes = kind === "income" ? incomesDueOn(settings, weekday) : [];
  const stashBalanceIn = (id: string, account: string) => balances.stashes[id]?.[account] ?? 0;

  const startSplit = () => {
    const other = active.find((account) => account.id !== accountId);
    setValue("installments", "1");
    splitFields.replace([
      { accountId, amount },
      { accountId: other?.id ?? "", amount: "" },
    ]);
  };
  const pickAccount = (id: string) => {
    if (id === "__split") {
      if (!isSplit) startSplit();
      return;
    }
    if (isSplit) splitFields.replace([]);
    setValue("accountId", id, { shouldValidate: true });
    if (kindOf(id) === "credit") setValue("stashId", "");
    else setValue("installments", "1");
  };
  const addSplit = () => {
    const remaining = amountMinor - splitSum;
    splitFields.append({ accountId: active.find((account) => !splits.some((split) => split.accountId === account.id))?.id ?? "", amount: remaining > 0 ? minorToInput(remaining) : "" });
  };

  const onSubmit = async (form: MovementForm) => {
    const result = draftFromForm(form, { accounts, categories, stashes });
    if ("field" in result) {
      setError(result.field, { message: result.message });
      return;
    }
    const { drafts } = result;
    const problem = checkMovements(drafts, { accounts, categories, stashes, movements });
    if (problem) {
      const field = formFieldOf(problem.issue);
      const splitField = drafts.length > 1 && (field === "amount" || field === "accountId") ? (`splits.${problem.index}.${field}` as const) : field;
      setError(splitField, { message: problem.issue.message });
      return;
    }
    setSaving(true);
    try {
      const saved = drafts.length > 1 ? await dispatch(recordSplitExpense(drafts)).unwrap() : [await dispatch(recordMovement(drafts[0])).unwrap()];
      const [first] = saved;
      const total = saved.reduce((sum, movement) => sum + movement.amountMinor, 0);
      const paidWith = accounts.find((account) => account.id === first.accountId);
      const reserve = first.kind === "expense" && paidWith?.card && saved.length === 1 ? accounts.find((account) => account.id === paidWith.card?.payFromAccountId) : undefined;
      const tail = first.installments ? `, ${first.installments} mensualidades de ${formatMinor(installmentAmount(first.amountMinor, first.installments, 1))}` : reserve ? `. Se reservó en ${reserve.name} para pagar la tarjeta` : "";
      toast.success(`Registrado: ${first.concept}, ${formatMinor(total)}${tail}.`);
      onClose();
      onRecorded?.(first);
    } catch {
      // El error del thunk ya se mostró (middleware de errores).
      setSaving(false);
    }
  };

  // ── Opciones ──────────────────────────────────────────────────────────────
  const moneyChoice = (account: Account, detail?: ReactNode): Choice => ({
    value: account.id,
    label: account.name,
    detail: detail ?? `Libre ${formatMinor(freeOf(account.id))}`,
    icon: <AccountBadge kind={account.kind} size="sm" />,
  });
  const payChoices: Choice[] = [
    ...money.map((account) => moneyChoice(account)),
    ...credit.map((account) => ({ value: account.id, label: account.name, detail: `Debes ${formatMinor(balances.debt[account.id] ?? 0)}`, icon: <AccountBadge kind="credit" size="sm" /> })),
    ...(active.length > 1 ? [{ value: "__split", label: "Varias", detail: "Efectivo + tarjeta…", icon: <span className="grid size-7 shrink-0 place-items-center rounded-md bg-fill"><Split className="size-3.5" aria-hidden="true" /></span> }] : []),
  ];
  const categoryChoices: Choice[] = activeCategories.map((category) => {
    const status = budgets.find((candidate) => candidate.category.id === category.id);
    return {
      value: category.id,
      label: category.name,
      detail: status ? (status.remainingMinor < 0 ? `Pasado ${formatMinor(-status.remainingMinor)}` : `Quedan ${formatMinor(status.remainingMinor)}`) : undefined,
      icon: <CategoryBadge color={category.color} icon={category.icon} size="sm" />,
    };
  });
  const stashChoices: Choice[] = activeStashes.map((stash) => ({
    value: stash.id,
    label: stash.name,
    detail: kind === "release" && accountId ? `Aquí: ${formatMinor(stashBalanceIn(stash.id, accountId))}` : formatMinor(Object.values(balances.stashes[stash.id] ?? {}).reduce((sum, value) => sum + value, 0)),
    icon: <CategoryBadge color={stash.color} icon="piggy" size="sm" />,
  }));
  const expenseStashes = activeStashes.filter((stash) => stashBalanceIn(stash.id, accountId) > 0);

  // ── Avisos del gasto ──────────────────────────────────────────────────────
  const freeHere = freeOf(accountId);
  const after = budget ? budget.remainingMinor - amountMinor : 0;
  const reserveAccount = payingCard?.payFrom;
  const reserveFree = reserveAccount ? freeOf(reserveAccount.id) : 0;
  const thisMonthPart = months > 1 ? 0 : amountMinor;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      <CredenzaHeader className="gap-3">
        <CredenzaTitle>{TITLES[kind]}</CredenzaTitle>
        <CredenzaDescription className="sr-only">Monto, con qué y en qué. Se guarda en el libro compartido.</CredenzaDescription>
        <div role="tablist" aria-label="Tipo de movimiento" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {RECORD_KINDS.filter((option) => (option.kind !== "cardPayment" || credit.length > 0) && ((option.kind !== "setAside" && option.kind !== "release") || activeStashes.length > 0)).map((option) => (
            <button
              key={option.kind}
              type="button"
              role="tab"
              aria-selected={kind === option.kind}
              onClick={() => changeKind(option.kind)}
              className={cn(
                "h-8 shrink-0 rounded-full px-3.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:h-9",
                kind === option.kind ? "bg-foreground text-background" : "bg-fill text-foreground/80 hover:bg-fill-strong",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </CredenzaHeader>

      {/* El monto: la cifra principal de la hoja. */}
      <div className="flex flex-col items-center gap-1.5">
        <Label htmlFor="record-amount" className="sr-only">
          Monto
        </Label>
        <div className="flex items-baseline justify-center gap-1">
          <span className="cifra cifra-lg text-muted-foreground" aria-hidden="true">
            $
          </span>
          <input
            id="record-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={errors.amount ? "record-amount-error" : undefined}
            className="cifra cifra-xl w-[7ch] min-w-0 bg-transparent text-center text-foreground caret-foreground outline-none placeholder:text-muted-foreground/40"
            style={{ width: `${Math.max(2, amount.length + 0.5)}ch` }}
            {...filteredField(register("amount"), sanitizeAmountText)}
          />
        </div>
        <FieldError id="record-amount-error" message={errors.amount?.message} />
        {kind === "cardPayment" && card && (
          <Pills
            label="Montos sugeridos"
            options={[
              ...(card.statement.amount > 0 ? [{ value: String(card.statement.amount), label: `Pago del corte · ${formatMinor(card.statement.amount)}` }] : []),
              ...(card.debt > 0 && card.debt !== card.statement.amount ? [{ value: String(card.debt), label: `Toda la deuda · ${formatMinor(card.debt)}` }] : []),
            ]}
            onChange={(value) => setValue("amount", minorToInput(Number(value)), { shouldValidate: true })}
          />
        )}
      </div>

      {dueIncomes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Toca hoy:</span>
          <Pills
            label="Ingresos de hoy"
            options={dueIncomes.map((income) => ({ value: income.id, label: income.label }))}
            onChange={(value) => {
              const income = dueIncomes.find((candidate) => candidate.id === value);
              if (!income) return;
              setValue("concept", income.label);
              setValue("accountId", income.accountId);
            }}
          />
        </div>
      )}

      {kind === "expense" && (
        <>
          <section className="space-y-2">
            <p id="record-pay-with" className="text-sm font-semibold">
              ¿Con qué pagaste?
            </p>
            <ChoiceTiles labelId="record-pay-with" choices={payChoices} value={isSplit ? "__split" : accountId} onChange={pickAccount} invalid={Boolean(errors.accountId)} />
            <FieldError id="record-accountId-error" message={errors.accountId?.message} />
            {payingCard && amountMinor > 0 && (
              <Hint tone={reserveAccount && thisMonthPart > reserveFree ? "warning" : "info"}>
                {months > 1
                  ? `${months} mensualidades de ${formatMinor(installmentAmount(amountMinor, months, 1))}. Cada una se reserva en ${reserveAccount?.name ?? "tu débito"} cuando se cobra (la primera en el corte del ${formatDay(installmentCutoffs(date || today, payingCard.account.card.cutoffDay, 1)[0])}).`
                  : reserveAccount && thisMonthPart > reserveFree
                    ? `Se reserva en ${reserveAccount.name} para pagarla, pero ahí solo hay ${formatMinor(Math.max(0, reserveFree))} libres.`
                    : `Tu efectivo no se toca: se reserva en ${reserveAccount?.name ?? "tu débito"} para pagar la tarjeta.`}
              </Hint>
            )}
            {!payingCard && !isSplit && amountMinor > 0 && kindOf(accountId) && amountMinor > freeHere && !stashId && (
              <Hint tone="warning">En {accounts.find((account) => account.id === accountId)?.name} hay {formatMinor(Math.max(0, freeHere))} libres: usarías dinero apartado o de tus tarjetas.</Hint>
            )}
          </section>

          {isSplit && (
            <fieldset className="min-w-0 space-y-2">
              <legend className="mb-1.5 text-sm font-semibold">Formas de pago</legend>
              {splitFields.fields.map((item, index) => (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <Controller
                        control={control}
                        name={`splits.${index}.accountId`}
                        render={({ field }) => (
                          <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger aria-label={`Forma de pago ${index + 1}`} aria-invalid={Boolean(errors.splits?.[index]?.accountId)} className="h-11 w-full rounded-xl">
                              <SelectValue placeholder="Elige" />
                            </SelectTrigger>
                            <SelectContent>
                              {active.map((account) => (
                                <SelectItem key={account.id} value={account.id}>
                                  {account.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    <div className="relative w-32 shrink-0">
                      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" aria-hidden="true">
                        $
                      </span>
                      <Input
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0.00"
                        aria-label={`Monto de la forma de pago ${index + 1}`}
                        aria-invalid={Boolean(errors.splits?.[index]?.amount)}
                        className="h-11 rounded-xl pl-6 tabular-nums"
                        {...filteredField(register(`splits.${index}.amount`), sanitizeAmountText)}
                      />
                    </div>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Quitar forma de pago ${index + 1}`} className="mt-1 shrink-0 rounded-full" onClick={() => (splits.length > 2 ? splitFields.remove(index) : splitFields.replace([]))}>
                      <X />
                    </Button>
                  </div>
                  <FieldError id={`record-split-${index}-error`} message={errors.splits?.[index]?.accountId?.message ?? errors.splits?.[index]?.amount?.message} />
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={splits.length >= active.length} onClick={addSplit}>
                  <Plus /> Otra forma de pago
                </Button>
                <span className={cn("text-xs tabular-nums", splitSum === amountMinor ? "text-muted-foreground" : "font-medium text-destructive")}>
                  Suman {formatMinor(splitSum)} de {formatMinor(amountMinor)}
                </span>
              </div>
            </fieldset>
          )}

          {payingCard && (
            <section className="space-y-2">
              <p className="text-sm font-semibold">¿De contado o a meses?</p>
              <Pills
                label="Plazo"
                value={installments}
                options={[{ value: "1", label: "De contado" }, ...INSTALLMENT_OPTIONS.map((option) => ({ value: String(option), label: `${option} MSI` }))]}
                onChange={(value) => setValue("installments", value)}
              />
              <FieldError id="record-installments-error" message={errors.installments?.message} />
            </section>
          )}

          <section className="space-y-2">
            <p id="record-category" className="text-sm font-semibold">
              ¿En qué?
            </p>
            <ChoiceTiles labelId="record-category" choices={categoryChoices} value={categoryId} onChange={(value) => setValue("categoryId", value, { shouldValidate: true })} invalid={Boolean(errors.categoryId)} />
            <FieldError id="record-categoryId-error" message={errors.categoryId?.message} />
            {budget && amountMinor > 0 && (
              <Hint tone={after < 0 ? "warning" : "info"}>
                {after < 0
                  ? `Con esto te pasas ${formatMinor(-after)} de tu tope de ${budget.category.name} ${BUDGET_PERIOD_CURRENT[budget.budget.period]} (${formatMinor(budget.budget.amountMinor)}).`
                  : `Te quedarían ${formatMinor(after)} de ${formatMinor(budget.budget.amountMinor)} en ${budget.category.name} ${BUDGET_PERIOD_CURRENT[budget.budget.period]}.`}
              </Hint>
            )}
          </section>
        </>
      )}

      {kind === "income" && (
        <section className="space-y-2">
          <p id="record-income-to" className="text-sm font-semibold">
            ¿A dónde entró?
          </p>
          <ChoiceTiles labelId="record-income-to" choices={money.map((account) => moneyChoice(account, formatMinor(balances.accounts[account.id] ?? 0)))} value={accountId} onChange={(value) => setValue("accountId", value, { shouldValidate: true })} invalid={Boolean(errors.accountId)} />
          <FieldError id="record-accountId-error" message={errors.accountId?.message} />
        </section>
      )}

      {kind === "transfer" && (
        <>
          <Pills
            label="Atajos"
            options={[
              { value: "withdraw", label: "Retiro del cajero (débito → efectivo)" },
              { value: "deposit", label: "Depósito (efectivo → débito)" },
            ]}
            onChange={(value) => {
              const debit = money.find((account) => account.kind === "debit");
              const cash = money.find((account) => account.kind === "cash");
              const [from, to] = value === "withdraw" ? [debit, cash] : [cash, debit];
              if (from) setValue("accountId", from.id);
              if (to) setValue("toAccountId", to.id);
            }}
          />
          <section className="space-y-2">
            <p id="record-from" className="text-sm font-semibold">
              Sale de
            </p>
            <ChoiceTiles labelId="record-from" choices={money.map((account) => moneyChoice(account, formatMinor(balances.accounts[account.id] ?? 0)))} value={accountId} onChange={(value) => setValue("accountId", value, { shouldValidate: true })} invalid={Boolean(errors.accountId)} />
            <FieldError id="record-accountId-error" message={errors.accountId?.message} />
          </section>
          <section className="space-y-2">
            <p id="record-to" className="text-sm font-semibold">
              Entra a
            </p>
            <ChoiceTiles
              labelId="record-to"
              choices={money.map((account) => ({ ...moneyChoice(account, formatMinor(balances.accounts[account.id] ?? 0)), disabled: account.id === accountId }))}
              value={toAccountId}
              onChange={(value) => setValue("toAccountId", value, { shouldValidate: true })}
              invalid={Boolean(errors.toAccountId)}
            />
            <FieldError id="record-toAccountId-error" message={errors.toAccountId?.message} />
          </section>
        </>
      )}

      {kind === "cardPayment" && (
        <>
          <section className="space-y-2">
            <p id="record-card" className="text-sm font-semibold">
              ¿Qué tarjeta?
            </p>
            <ChoiceTiles
              labelId="record-card"
              choices={credit.map((account) => ({ value: account.id, label: account.name, detail: `Debes ${formatMinor(balances.debt[account.id] ?? 0)}`, icon: <AccountBadge kind="credit" size="sm" /> }))}
              value={toAccountId}
              onChange={(value) => setValue("toAccountId", value, { shouldValidate: true })}
              invalid={Boolean(errors.toAccountId)}
            />
            <FieldError id="record-toAccountId-error" message={errors.toAccountId?.message} />
            {card && <Hint>{card.statement.amount > 0 ? `Corte del ${formatDay(card.statement.cutoff)}: ${formatMinor(card.statement.amount)}, ${dueText(card.statement.due, card.statement.daysLeft)}.` : `El corte del ${formatDay(card.statement.cutoff)} ya está pagado.`}</Hint>}
          </section>
          <section className="space-y-2">
            <p id="record-pay-from" className="text-sm font-semibold">
              ¿Con qué la pagas?
            </p>
            <ChoiceTiles labelId="record-pay-from" choices={money.map((account) => moneyChoice(account, formatMinor(balances.accounts[account.id] ?? 0)))} value={accountId} onChange={(value) => setValue("accountId", value, { shouldValidate: true })} invalid={Boolean(errors.accountId)} />
            <FieldError id="record-accountId-error" message={errors.accountId?.message} />
          </section>
        </>
      )}

      {(kind === "setAside" || kind === "release") && (
        <>
          <section className="space-y-2">
            <p id="record-stash" className="text-sm font-semibold">
              {kind === "setAside" ? "¿En qué apartado?" : "¿De qué apartado?"}
            </p>
            <ChoiceTiles labelId="record-stash" choices={stashChoices} value={stashId} onChange={(value) => setValue("stashId", value, { shouldValidate: true })} invalid={Boolean(errors.stashId)} />
            <FieldError id="record-stashId-error" message={errors.stashId?.message} />
          </section>
          <section className="space-y-2">
            <p id="record-stash-account" className="text-sm font-semibold">
              {kind === "setAside" ? "¿De qué dinero?" : "¿Dónde está?"}
            </p>
            <ChoiceTiles
              labelId="record-stash-account"
              choices={money.map((account) => moneyChoice(account, kind === "setAside" ? `Libre ${formatMinor(freeOf(account.id))}` : `En el apartado ${formatMinor(stashBalanceIn(stashId, account.id))}`))}
              value={accountId}
              onChange={(value) => setValue("accountId", value, { shouldValidate: true })}
              invalid={Boolean(errors.accountId)}
            />
            <FieldError id="record-accountId-error" message={errors.accountId?.message} />
          </section>
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          <Label htmlFor="record-concept">{kind === "income" ? "¿De qué es?" : "Concepto (opcional)"}</Label>
          <Input
            id="record-concept"
            autoComplete="off"
            placeholder={kind === "income" ? "Nómina" : kind === "expense" ? (activeCategories.find((category) => category.id === categoryId)?.name ?? "Súper") : ""}
            aria-invalid={Boolean(errors.concept)}
            className="h-11 rounded-xl"
            {...register("concept")}
          />
          <FieldError id="record-concept-error" message={errors.concept?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="record-date">Fecha</Label>
          <Input id="record-date" type="date" max={today} aria-invalid={Boolean(errors.date)} className="h-11 rounded-xl sm:w-40" {...register("date")} />
          <FieldError id="record-date-error" message={errors.date?.message} />
        </div>
      </div>

      {kind === "expense" && !payingCard && !isSplit && expenseStashes.length > 0 && (
        <div className="space-y-2">
          <button type="button" className="flex items-center gap-1 text-sm font-medium text-link outline-none focus-visible:underline" aria-expanded={more || Boolean(stashId)} onClick={() => setMore((value) => !value)}>
            ¿Lo pagaste con un apartado? <ChevronDown className={cn("size-4 transition-transform", (more || stashId) && "rotate-180")} aria-hidden="true" />
          </button>
          {(more || stashId) && (
            <Pills
              label="Apartado"
              value={stashId}
              options={[{ value: "", label: "No, de lo libre" }, ...expenseStashes.map((stash) => ({ value: stash.id, label: `${stash.name} · ${formatMinor(stashBalanceIn(stash.id, accountId))}` }))]}
              onChange={(value) => setValue("stashId", value)}
            />
          )}
        </div>
      )}

      <FieldError id="record-root-error" message={errors.root?.message} />

      <CredenzaFooter className="gap-2 px-0">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving} className="min-w-32">
          {kind === "expense" ? "Registrar gasto" : kind === "income" ? "Registrar ingreso" : "Guardar"}
        </Button>
      </CredenzaFooter>
    </form>
  );
}
