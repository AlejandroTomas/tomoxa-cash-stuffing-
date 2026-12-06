"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Scale } from "lucide-react";
import { Amount } from "@/components/figures/Amount";
import { Page, PageHeader } from "@/components/shell/Page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { selectIsLoading } from "@/store/loadingSelectors";
import { showDialog } from "@/utils/dialogService";
import { formatMinor, parseAmountMinor } from "../../domain/money";
import { reconcileDrafts, reconcileLines, type ReconcileLine } from "../../domain/reconcile";
import type { Account, LedgerSnapshot } from "../../domain/types";
import { reconcileLedger } from "../../ledgerSlice";
import { selectAccounts, selectBalances, selectCategories, selectMovements, selectStashes } from "../../selector";
import { AccountBadge } from "../shared/visuals";

/** "0" también vale (efectivo en cero); vacío = no lo contaste. */
function parseCount(text: string): number | null | "invalid" {
  const clean = text.trim();
  if (!clean) return null;
  if (/^[\s$0.,]+$/.test(clean)) return 0;
  return parseAmountMinor(clean) ?? "invalid";
}

const HINTS: Record<Account["kind"], { ask: string; hint: string }> = {
  cash: { ask: "¿Cuánto contaste?", hint: "Todo tu efectivo junto: cartera, sobres y lo de la casa." },
  debit: { ask: "¿Cuánto dice tu banco?", hint: "El saldo disponible en la app de tu banco." },
  credit: { ask: "¿Cuánto debes en total?", hint: "La deuda total en la app de tu banco, incluidos los meses sin intereses." },
};

/** "+$241.50 más de lo que dice la app" / "Cuadra". En una tarjeta habla de deuda. */
function differenceText(line: ReconcileLine): { text: string; tone: "ok" | "up" | "down" } {
  if (line.countedMinor === null) return { text: "Sin contar: no se toca.", tone: "ok" };
  if (!line.differenceMinor) return { text: "Cuadra con la app.", tone: "ok" };
  const amount = formatMinor(Math.abs(line.differenceMinor));
  if (line.account.kind === "credit") return { text: line.differenceMinor > 0 ? `Debes ${amount} más de lo que dice la app.` : `Debes ${amount} menos de lo que dice la app.`, tone: line.differenceMinor > 0 ? "down" : "up" };
  return { text: line.differenceMinor > 0 ? `Tienes ${amount} más de lo que dice la app.` : `Tienes ${amount} menos de lo que dice la app.`, tone: line.differenceMinor > 0 ? "up" : "down" };
}

interface Result {
  lines: ReconcileLine[];
  released: { stash: string; account: string; amountMinor: number }[];
}

/**
 * Cuadrar mi dinero: regresar lo apartado a libre, contar lo real de cada
 * cuenta y que la app se ajuste a eso, como si se empezara de cero pero sin
 * borrar el historial (lo nuevo son movimientos de ajuste). Al final, la tabla
 * de dónde estaba cada peso y cuánto se ajustó.
 */
export function ReconcilePage() {
  const dispatch = useAppDispatch();
  const today = useToday();
  const accounts = useAppSelector(selectAccounts);
  const categories = useAppSelector(selectCategories);
  const stashes = useAppSelector(selectStashes);
  const movements = useAppSelector(selectMovements);
  const balances = useAppSelector(selectBalances);
  const saving = useAppSelector(selectIsLoading(reconcileLedger));
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [release, setRelease] = useState(true);
  const [result, setResult] = useState<Result | null>(null);

  const snapshot: LedgerSnapshot = useMemo(() => ({ accounts, categories, stashes, movements }), [accounts, categories, stashes, movements]);
  const parsed = Object.fromEntries(Object.entries(texts).map(([id, text]) => [id, parseCount(text)]));
  const invalid = Object.values(parsed).some((value) => value === "invalid");
  const counts = Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
  const lines = reconcileLines(snapshot, counts, balances);
  const stashed = stashes.flatMap((stash) =>
    Object.entries(balances.stashes[stash.id] ?? {})
      .filter(([, amountMinor]) => amountMinor > 0)
      .map(([accountId, amountMinor]) => ({ stash: stash.name, account: accounts.find((account) => account.id === accountId)?.name ?? "", amountMinor })),
  );
  const drafts = invalid ? [] : reconcileDrafts(snapshot, { date: today, counts, releaseStashes: release });
  const adjustments = drafts.filter((draft) => draft.kind === "adjustment").length;
  const releases = drafts.length - adjustments;
  // Si los apartados se quedan, no se puede contar menos de lo apartado en esa cuenta.
  const belowStashed = !release ? lines.find((line) => line.countedMinor !== null && line.countedMinor < line.stashedMinor) : undefined;

  const submit = () => {
    const before = lines;
    const released = release ? stashed : [];
    showDialog({
      type: "question",
      title: "¿Cuadrar tu dinero?",
      message: [
        releases ? `${releases} ${releases === 1 ? "salida de apartado" : "salidas de apartados"} a libre` : null,
        adjustments ? `${adjustments} ${adjustments === 1 ? "ajuste" : "ajustes"} para que la app diga lo que contaste` : null,
      ]
        .filter(Boolean)
        .join(" y ")
        .concat(", con fecha de hoy. Tu historial no se borra y cada ajuste se puede cancelar desde Movimientos."),
      confirmText: "Cuadrar",
      cancelText: "Revisar",
      onConfirm: () => {
        void dispatch(reconcileLedger({ date: today, counts, releaseStashes: release }))
          .unwrap()
          .then(() => {
            setResult({ lines: before, released });
            setTexts({});
            toast.success("Listo: tu dinero cuadra.");
          })
          .catch(() => undefined);
      },
    });
  };

  if (result) return <ReconcileResult result={result} onAgain={() => setResult(null)} />;

  return (
    <Page className="max-w-2xl">
      <PageHeader
        back={{ href: "/dinero", label: "Dinero" }}
        title="Cuadrar mi dinero"
        description="Cuenta lo que tienes de verdad y la app se ajusta a eso, como si empezaras de cero. Tu historial no se borra: los ajustes quedan como movimientos."
      />

      {stashed.length > 0 && (
        <Card className="gap-4">
          <CardHeader>
            <CardTitle>1. Lo apartado</CardTitle>
            <CardDescription>Así está repartido hoy. Regresarlo a libre lo deja todo junto en su cuenta (no sale dinero).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="divide-y divide-divider rounded-xl bg-fill px-4">
              {stashed.map((row) => (
                <li key={`${row.stash}-${row.account}`} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span className="text-[0.9375rem]">
                    {row.stash} <span className="text-sm text-muted-foreground">· {row.account}</span>
                  </span>
                  <Amount minor={row.amountMinor} size="sm" cents />
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-divider px-4 py-3">
              <Label htmlFor="release-all" className="text-[0.9375rem] font-medium">
                Regresar todo lo apartado a libre
              </Label>
              <Switch id="release-all" checked={release} onCheckedChange={setRelease} />
            </div>
          </CardContent>
        </Card>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="count-title">
        <div>
          <h2 id="count-title" className="text-lg font-semibold">
            {stashed.length > 0 ? "2. " : ""}Cuenta y escribe lo real
          </h2>
          <p className="text-sm text-muted-foreground">Lo que dejes vacío no se toca.</p>
        </div>
        {lines.map((line) => {
          const { ask, hint } = HINTS[line.account.kind];
          const diff = differenceText(line);
          const text = texts[line.account.id] ?? "";
          const wrong = parsed[line.account.id] === "invalid";
          return (
            <Card key={line.account.id} className="gap-4 py-5">
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <AccountBadge kind={line.account.kind} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.9375rem] font-semibold">{line.account.name}</p>
                    <p className="text-xs text-muted-foreground">{hint}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-fill px-3 py-2.5">
                    <p className="text-xs text-muted-foreground">{line.account.kind === "credit" ? "La app dice que debes" : "La app dice"}</p>
                    <Amount minor={line.appMinor} size="sm" cents className="mt-1" />
                    {line.stashedMinor > 0 && <p className="mt-1 text-xs text-muted-foreground">{formatMinor(line.stashedMinor)} apartados</p>}
                  </div>
                  <label className={cn("flex flex-col rounded-xl border px-3 py-2.5 focus-within:ring-[3px] focus-within:ring-ring/50", wrong ? "border-destructive" : "border-border")}>
                    <span className="text-xs text-muted-foreground">{ask}</span>
                    <span className="mt-1 flex items-baseline gap-0.5">
                      <span className="cifra cifra-sm cifra-unidad">$</span>
                      <input
                        inputMode="decimal"
                        autoComplete="off"
                        value={text}
                        placeholder={(line.appMinor / 100).toFixed(2)}
                        onChange={(event) => setTexts((current) => ({ ...current, [line.account.id]: event.target.value }))}
                        aria-invalid={wrong}
                        aria-label={`${ask} ${line.account.name}`}
                        className="cifra cifra-sm w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground/40"
                      />
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <p className={cn("text-sm", wrong ? "text-destructive" : diff.tone === "ok" ? "text-muted-foreground" : diff.tone === "up" ? "text-success" : "text-warning")}>
                    {wrong ? "Escribe un monto como 1,250.50." : diff.text}
                  </p>
                  {!text && (
                    <Button variant="ghost" size="sm" className="shrink-0 rounded-lg" onClick={() => setTexts((current) => ({ ...current, [line.account.id]: (line.appMinor / 100).toFixed(2) }))}>
                      Está bien así
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <Card className="gap-3 py-5">
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {belowStashed
              ? `En ${belowStashed.account.name} contaste menos de lo apartado (${formatMinor(belowStashed.stashedMinor)}). Regresa lo apartado a libre o revisa el monto.`
              : drafts.length
                ? `Se registran ${[releases ? `${releases} ${releases === 1 ? "salida de apartado" : "salidas de apartados"}` : null, adjustments ? `${adjustments} ${adjustments === 1 ? "ajuste" : "ajustes"}` : null].filter(Boolean).join(" y ")} con fecha de hoy.`
                : "Escribe lo que contaste. Si todo cuadra, no hace falta registrar nada."}
          </p>
          <Button className="h-12 w-full rounded-xl text-base" disabled={!drafts.length || invalid || Boolean(belowStashed) || saving} onClick={submit}>
            <Scale /> {saving ? "Cuadrando…" : "Cuadrar"}
          </Button>
        </CardContent>
      </Card>
    </Page>
  );
}

/** La tabla final: de dónde estaba cada peso, lo real y cuánto se ajustó. */
function ReconcileResult({ result, onAgain }: { result: Result; onAgain: () => void }) {
  const counted = result.lines.filter((line) => line.countedMinor !== null);
  return (
    <Page className="max-w-2xl">
      <PageHeader back={{ href: "/dinero", label: "Dinero" }} title="Tu dinero cuadra" description="Así estaba en la app, lo que contaste y lo que se ajustó. Desde hoy la app dice lo mismo que tu cartera y tu banco." />

      <div className="flex items-center gap-3 rounded-2xl border border-success/30 bg-success/10 p-4">
        <CheckCircle2 className="size-6 shrink-0 text-success" aria-hidden="true" />
        <p className="text-sm">
          Listo. Los ajustes quedaron en <strong>Movimientos</strong> como “Ajuste de conteo”; no cuentan como gasto ni ingreso, y cada uno se puede cancelar.
        </p>
      </div>

      {counted.length > 0 && (
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>De dónde estaba</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[19rem] text-sm tabular-nums">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-2 font-normal">Cuenta</th>
                  <th className="py-2 pr-2 text-right font-normal">La app decía</th>
                  <th className="py-2 pr-2 text-right font-normal">Real</th>
                  <th className="py-2 text-right font-normal">Ajuste</th>
                </tr>
              </thead>
              <tbody>
                {counted.map((line) => (
                  <tr key={line.account.id} className="border-t border-divider">
                    <td className="py-3 pr-2">
                      <span className="font-medium">{line.account.name}</span>
                      {line.account.kind === "credit" && <span className="block text-xs text-muted-foreground">deuda</span>}
                      {line.stashedMinor > 0 && <span className="block text-xs text-muted-foreground">{formatMinor(line.stashedMinor)} apartados</span>}
                    </td>
                    <td className="py-3 pr-2 text-right text-muted-foreground">{formatMinor(line.appMinor)}</td>
                    <td className="py-3 pr-2 text-right font-semibold">{formatMinor(line.countedMinor ?? 0)}</td>
                    <td className={cn("py-3 text-right font-semibold", line.differenceMinor === 0 ? "text-muted-foreground" : "text-foreground")}>
                      {line.differenceMinor === 0 ? "—" : `${line.differenceMinor > 0 ? "+" : "−"}${formatMinor(Math.abs(line.differenceMinor))}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {result.released.length > 0 && (
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>Regresó a libre</CardTitle>
            <CardDescription>Lo que estaba apartado; ahora es parte de lo libre de su cuenta.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-divider">
              {result.released.map((row) => (
                <li key={`${row.stash}-${row.account}`} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                  <span>
                    {row.stash} <span className="text-muted-foreground">· {row.account}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatMinor(row.amountMinor)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild className="h-11 rounded-xl">
          <Link href="/dinero">Ver mi dinero</Link>
        </Button>
        <Button asChild variant="outline" className="h-11 rounded-xl">
          <Link href="/movimientos">Ver movimientos</Link>
        </Button>
        <Button variant="ghost" className="h-11 rounded-xl" onClick={onAgain}>
          Cuadrar otra vez
        </Button>
      </div>
    </Page>
  );
}
