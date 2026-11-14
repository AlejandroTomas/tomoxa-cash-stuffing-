"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, FileUp, Info } from "lucide-react";
import { Page, PageHeader } from "@/components/shell/Page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { cn } from "@/lib/utils";
import { ACCOUNT_KIND_LABELS } from "../../domain/accounts";
import { UNASSIGNED_ENVELOPE_ID } from "../../domain/envelopes";
import { formatMinor } from "../../domain/money";
import { findDuplicate, findHeaderRow, guessMapping, importable, parseCsv, readStatement, statementDraft, suggestEnvelope, type ColumnMapping, type StatementRow } from "../../domain/statementImport";
import { importStatement } from "../../ledgerSlice";
import { selectAccounts, selectActiveEnvelopes, selectBalances, selectMovements } from "../../selector";
import { formatDay } from "../format";

const NONE = "none";
const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface RowChoice {
  include: boolean;
  envelopeId: string;
}

/**
 * Importar el estado de cuenta (CSV de la banca en línea): elegir la cuenta,
 * revisar columnas, elegir qué renglones entran y a qué sobre. Lo ya registrado
 * se marca como duplicado. Se guardan todos o ninguno.
 */
export function ImportStatementPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const accounts = useAppSelector(selectAccounts).filter((account) => !account.archived);
  const envelopes = useAppSelector(selectActiveEnvelopes);
  const movements = useAppSelector(selectMovements);
  const balances = useAppSelector(selectBalances);
  const fileRef = useRef<HTMLInputElement>(null);

  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<string[][]>([]);
  const [headerIndex, setHeaderIndex] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [chargesAreNegative, setChargesAreNegative] = useState(true);
  const [choices, setChoices] = useState<Record<number, RowChoice>>({});
  const [saving, setSaving] = useState(false);

  const account = accounts.find((candidate) => candidate.id === accountId);
  const header = rows[headerIndex] ?? [];
  const activeIds = new Set(envelopes.map((envelope) => envelope.id));
  const reserves = new Set(accounts.map((candidate) => candidate.card?.reserveEnvelopeId));
  const fallbackEnvelope = envelopes.find((envelope) => envelope.id !== UNASSIGNED_ENVELOPE_ID && !reserves.has(envelope.id))?.id ?? UNASSIGNED_ENVELOPE_ID;

  const statement = mapping ? readStatement(rows, headerIndex, mapping, { chargesAreNegative }) : { rows: [], skipped: 0 };

  const reviewed = statement.rows.map((row) => {
        const duplicate = account ? findDuplicate(row, account.id, movements, balances.reversed) : undefined;
        const allowed = account ? importable(row, account.kind) : false;
        const choice = choices[row.line] ?? { include: allowed && !duplicate, envelopeId: suggestEnvelope(row.concept, movements, activeIds) ?? fallbackEnvelope };
        return { row, duplicate, allowed, choice };
      });
  const selected = reviewed.filter((item) => item.allowed && item.choice.include);
  const outTotal = selected.filter((item) => item.row.direction === "out").reduce((sum, item) => sum + item.row.amountMinor, 0);
  const inTotal = selected.filter((item) => item.row.direction === "in").reduce((sum, item) => sum + item.row.amountMinor, 0);

  const choose = (row: StatementRow, patch: Partial<RowChoice>) => {
    const current = reviewed.find((item) => item.row.line === row.line)?.choice;
    if (current) setChoices((all) => ({ ...all, [row.line]: { ...current, ...patch } }));
  };

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error("El archivo pesa más de 5 MB.");
      return;
    }
    const parsed = parseCsv(await file.text());
    if (parsed.length < 2) {
      toast.error("No encontramos renglones en ese archivo. ¿Es un CSV?");
      return;
    }
    const index = findHeaderRow(parsed);
    setRows(parsed);
    setHeaderIndex(index);
    setMapping(guessMapping(parsed[index]));
    setChoices({});
    setFileName(file.name);
  };

  const setAll = (patch: Partial<RowChoice>) =>
    setChoices(Object.fromEntries(reviewed.map((item) => [item.row.line, { ...item.choice, ...patch, include: patch.include === undefined ? item.choice.include : patch.include && item.allowed && !item.duplicate }])));

  const save = async () => {
    if (!account || !selected.length) return;
    // En orden de fecha (los ingresos primero en un mismo día): así el débito no queda en negativo a medio camino.
    const drafts = [...selected]
      .sort((a, b) => a.row.date.localeCompare(b.row.date) || (a.row.direction === b.row.direction ? 0 : a.row.direction === "in" ? -1 : 1))
      .map((item) => statementDraft(item.row, account.id, item.choice.envelopeId));
    setSaving(true);
    try {
      const added = await dispatch(importStatement(drafts)).unwrap();
      toast.success(`Importaste ${added.length} movimientos.`);
      router.push("/movimientos");
    } catch {
      // El middleware ya mostró por qué (p. ej., el débito no alcanza en algún renglón).
    } finally {
      setSaving(false);
    }
  };

  const columnOptions = header.map((cell, index) => ({ value: String(index), label: cell || `Columna ${index + 1}` }));
  const setColumn = (key: keyof ColumnMapping, value: string) => {
    const base: ColumnMapping = mapping ?? { date: 0, concept: 1 };
    const next: ColumnMapping = { ...base };
    if (value === NONE) delete next[key];
    else next[key] = Number(value);
    setMapping(next);
    setChoices({});
  };
  const twoColumns = mapping ? mapping.amount === undefined : false;

  return (
    <Page>
      <PageHeader
        back={{ href: "/movimientos", label: "Movimientos" }}
        title="Importar estado de cuenta"
        description="Sube el CSV que descargas de tu banca en línea. Nada se guarda hasta que lo confirmes."
        actions={
          <Button className="rounded-lg" disabled={!selected.length || saving} onClick={() => void save()}>
            <FileUp /> {saving ? "Importando…" : `Importar ${selected.length || ""}`.trim()}
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>1. Cuenta y archivo</CardTitle>
            <CardDescription>¿De qué cuenta es el estado?</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Select value={accountId} onValueChange={(value) => { setAccountId(value); setChoices({}); }}>
              <SelectTrigger aria-label="Cuenta" className="w-full rounded-lg">
                <SelectValue placeholder="Elige la cuenta" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((candidate) => (
                  <SelectItem key={candidate.id} value={candidate.id}>
                    {candidate.name} · {ACCOUNT_KIND_LABELS[candidate.kind].toLocaleLowerCase("es")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-background px-4 py-6 text-center text-sm outline-none transition-colors hover:bg-fill focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <FileSpreadsheet className="size-6 text-muted-foreground" aria-hidden="true" />
              <span className="font-medium">{fileName ?? "Elegir archivo CSV"}</span>
              <span className="text-xs text-muted-foreground">{fileName ? `${statement.rows.length} movimientos leídos${statement.skipped ? ` · ${statement.skipped} renglones ignorados` : ""}` : "Separado por comas, punto y coma o tabulador"}</span>
            </button>
            <input ref={fileRef} type="file" accept=".csv,text/csv,.txt" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => void onFile(event.target.files?.[0])} />
            {account?.kind === "credit" && (
              <p className="flex gap-2 rounded-lg bg-info/10 p-3 text-xs text-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0 text-info" aria-hidden="true" />
                En una tarjeta solo se importan las compras. Los pagos a la tarjeta regístralos con “Pagar tarjeta” (salen de tu débito).
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>2. Columnas</CardTitle>
            <CardDescription>{rows.length ? (mapping ? "Las reconocimos solas; corrígelas si algo no cuadra." : "No las reconocimos: dinos cuál es cuál.") : "Aparecen al elegir el archivo."}</CardDescription>
          </CardHeader>
          {rows.length > 0 && (
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <ColumnSelect label="Renglón de encabezados" value={String(headerIndex)} onChange={(value) => { const index = Number(value); setHeaderIndex(index); setMapping(guessMapping(rows[index])); setChoices({}); }} options={rows.slice(0, 20).map((row, index) => ({ value: String(index), label: `${index + 1}: ${row.filter(Boolean).slice(0, 3).join(" · ").slice(0, 40)}` }))} />
              <ColumnSelect label="Fecha" value={mapping ? String(mapping.date) : NONE} onChange={(value) => setColumn("date", value)} options={columnOptions} />
              <ColumnSelect label="Concepto" value={mapping ? String(mapping.concept) : NONE} onChange={(value) => setColumn("concept", value)} options={columnOptions} />
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Montos</Label>
                <Select
                  value={twoColumns ? "split" : "signed"}
                  onValueChange={(value) => {
                    const base = mapping ?? { date: 0, concept: 1 };
                    const { amount, charge, credit, ...rest } = base;
                    setMapping(value === "split" ? { ...rest, charge: charge ?? amount ?? 2, ...(credit !== undefined ? { credit } : {}) } : { ...rest, amount: amount ?? charge ?? 2 });
                    setChoices({});
                  }}
                >
                  <SelectTrigger className="w-full rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="signed">Una columna con signo</SelectItem>
                    <SelectItem value="split">Cargos y abonos separados</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {twoColumns ? (
                <>
                  <ColumnSelect label="Cargos (salidas)" value={mapping?.charge !== undefined ? String(mapping.charge) : NONE} onChange={(value) => setColumn("charge", value)} options={columnOptions} optional />
                  <ColumnSelect label="Abonos (entradas)" value={mapping?.credit !== undefined ? String(mapping.credit) : NONE} onChange={(value) => setColumn("credit", value)} options={columnOptions} optional />
                </>
              ) : (
                <>
                  <ColumnSelect label="Monto" value={mapping?.amount !== undefined ? String(mapping.amount) : NONE} onChange={(value) => setColumn("amount", value)} options={columnOptions} />
                  <div className="flex items-center gap-2 self-end pb-2">
                    <Switch id="negative" checked={chargesAreNegative} onCheckedChange={(value) => { setChargesAreNegative(value); setChoices({}); }} />
                    <Label htmlFor="negative" className="text-sm font-normal">
                      Los cargos vienen en negativo
                    </Label>
                  </div>
                </>
              )}
            </CardContent>
          )}
        </Card>
      </div>

      {reviewed.length > 0 && (
        <Card className="gap-0 py-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-divider p-4">
            <div className="min-w-0 flex-1">
              <p className="text-[0.95rem] font-semibold">3. Revisa y elige</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {selected.length} de {reviewed.length} · gastos {formatMinor(outTotal)} · ingresos {formatMinor(inTotal)} · los ingresos entran a Disponible
              </p>
            </div>
            <Select onValueChange={(envelopeId) => setAll({ envelopeId })}>
              <SelectTrigger size="sm" className="h-8 w-auto rounded-lg border-transparent bg-fill text-xs shadow-none">
                <SelectValue placeholder="Sobre para todos…" />
              </SelectTrigger>
              <SelectContent>
                {envelopes.map((envelope) => (
                  <SelectItem key={envelope.id} value={envelope.id}>
                    {envelope.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="ghost" size="sm" className="h-8 rounded-lg text-xs" onClick={() => setAll({ include: true })}>
              Elegir todos
            </Button>
            <Button variant="ghost" size="sm" className="h-8 rounded-lg text-xs" onClick={() => setAll({ include: false })}>
              Ninguno
            </Button>
          </div>
          <ul className="divide-y divide-divider">
            {reviewed.map(({ row, duplicate, allowed, choice }) => (
              <li key={row.line} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:flex-nowrap", !allowed && "opacity-60")}>
                <Checkbox checked={allowed && choice.include} disabled={!allowed} onCheckedChange={(value) => choose(row, { include: value === true })} aria-label={`Importar ${row.concept}`} />
                <span className="w-14 shrink-0 text-xs text-muted-foreground tabular-nums">{formatDay(row.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{row.concept}</span>
                  <span className="flex flex-wrap gap-1.5 pt-0.5">
                    {duplicate && <Badge variant="secondary" className="text-[0.6875rem]">Ya registrado: {duplicate.concept}</Badge>}
                    {!allowed && <Badge variant="secondary" className="text-[0.6875rem]">Pago a la tarjeta: no se importa</Badge>}
                  </span>
                </span>
                <span className={cn("w-28 shrink-0 text-right text-sm font-semibold tabular-nums", row.direction === "in" && "text-success")}>
                  {row.direction === "in" ? "+" : "−"}
                  {formatMinor(row.amountMinor)}
                </span>
                {row.direction === "out" ? (
                  <Select value={choice.envelopeId} onValueChange={(envelopeId) => choose(row, { envelopeId })} disabled={!allowed}>
                    <SelectTrigger size="sm" aria-label="Sobre" className="h-8 w-full rounded-lg text-xs sm:w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {envelopes.map((envelope) => (
                        <SelectItem key={envelope.id} value={envelope.id}>
                          {envelope.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="w-full text-xs text-muted-foreground sm:w-40">→ Disponible</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}

function ColumnSelect({ label, value, onChange, options, optional }: { label: string; value: string; onChange: (value: string) => void; options: readonly { value: string; label: string }[]; optional?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full rounded-lg">
          <SelectValue placeholder="Elige la columna" />
        </SelectTrigger>
        <SelectContent>
          {optional && <SelectItem value={NONE}>No viene</SelectItem>}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
