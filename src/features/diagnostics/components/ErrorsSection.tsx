"use client";

import { useEffect, useMemo, useState } from "react";
import { Bug, ChevronRight, FlaskConical, RefreshCw, Smartphone, Trash2, Zap } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Button } from "@/components/ui/button";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { cn } from "@/lib/utils";
import { selectIsLoading } from "@/store/loadingSelectors";
import { showDialog } from "@/utils/dialogService";
import { clearClientErrors, fetchClientErrors, sendTestError } from "../diagnosticsSlice";
import { CLIENT_ERROR_KIND_LABELS, deviceLabel, type StoredClientError } from "../domain/clientError";
import { selectClientErrors } from "../selector";

type Filter = "all" | "crash" | "errors";

const FILTERS = [
  { value: "all", label: "Todos" },
  { value: "crash", label: "Cierres" },
  { value: "errors", label: "Errores" },
] as const;

const when = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * Errores de todos los dispositivos (los sube la outbox de cada navegador). Se
 * ven desde cualquier teléfono o computadora con sesión: así se revisa lo que
 * pasó en un teléfono que falla desde otro que sí sirve.
 */
export function ErrorsSection() {
  const dispatch = useAppDispatch();
  const errors = useAppSelector(selectClientErrors);
  const loading = useAppSelector(selectIsLoading(fetchClientErrors));
  const sending = useAppSelector(selectIsLoading(sendTestError));
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    void dispatch(fetchClientErrors());
  }, [dispatch]);

  const shown = useMemo(
    () => (errors ?? []).filter((error) => filter === "all" || (filter === "crash" ? error.kind === "crash" : error.kind !== "crash")),
    [errors, filter],
  );

  const sendTest = async () => {
    try {
      await dispatch(sendTestError()).unwrap();
      toast.success("Error de prueba enviado: ya aparece en la lista.");
    } catch {
      // El middleware ya mostró el error.
    }
  };

  const clearAll = () =>
    showDialog({
      type: "warning",
      title: "¿Borrar todos los errores?",
      message: "Se borran los errores guardados de todos los dispositivos. Los nuevos se seguirán guardando.",
      confirmText: "Borrar",
      cancelText: "Cancelar",
      onConfirm: () => void dispatch(clearClientErrors()),
    });

  return (
    <section aria-labelledby="errors-title" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 id="errors-title" className="text-sm font-medium text-muted-foreground">
            Errores de los dispositivos
          </h3>
          <p className="text-xs text-muted-foreground">
            Cada teléfono guarda sus errores y los sube solo. Un <span className="font-medium text-foreground">cierre</span> es cuando la página se cerró de golpe mientras se veía (en iPhone suele ser Safari sin memoria).
          </p>
        </div>
        <SegmentedControl label="Qué errores" size="sm" value={filter} onChange={setFilter} options={FILTERS} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" className="rounded-lg" disabled={loading} onClick={() => void dispatch(fetchClientErrors())}>
          <RefreshCw className={cn(loading && "animate-spin")} /> Actualizar
        </Button>
        <Button type="button" size="sm" variant="outline" className="rounded-lg" disabled={sending} onClick={() => void sendTest()}>
          <FlaskConical /> Mandar uno de prueba
        </Button>
        {errors && errors.length > 0 && (
          <Button type="button" size="sm" variant="ghost" className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={clearAll}>
            <Trash2 /> Borrar todos
          </Button>
        )}
      </div>

      {errors === null ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{loading ? "Leyendo errores…" : "No se pudieron leer los errores."}</p>
      ) : shown.length === 0 ? (
        <EmptyState icon={Bug} title="Sin errores" text={filter === "all" ? "Ningún dispositivo ha reportado errores." : "No hay de este tipo."} />
      ) : (
        <ul className="divide-y divide-divider overflow-hidden rounded-xl border border-border">
          {shown.map((error) => (
            <ErrorRow key={error.id} error={error} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ErrorRow({ error }: { error: StoredClientError }) {
  const crash = error.kind === "crash";
  const Icon = crash ? Zap : Bug;
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start gap-3 px-3 py-3 outline-none hover:bg-fill focus-visible:bg-fill [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg", crash ? "bg-chart-3/15 text-chart-3" : "bg-destructive/10 text-destructive")}>
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-sm font-medium break-words text-foreground">{error.message || error.name}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Smartphone className="size-3" aria-hidden="true" />
                {deviceLabel(error.userAgent)}
              </span>
              <span>{error.route || "/"}</span>
              <span>@{error.username}</span>
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground tabular-nums">
            <span>{when.format(new Date(error.lastAt))}</span>
            <span className="inline-flex items-center gap-1">
              {CLIENT_ERROR_KIND_LABELS[error.kind]}
              {error.count > 1 && <span className="font-medium text-foreground">×{error.count}</span>}
              <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
            </span>
          </span>
        </summary>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 bg-fill px-3 py-3 text-xs">
          <Fact term="Dónde" value={error.context} />
          <Fact term="Tipo" value={`${error.name}${error.code ? ` · ${error.code}` : ""}`} />
          {error.debugMessage && <Fact term="Detalle" value={error.debugMessage} />}
          <Fact term="Ventana" value={`${error.viewport}${error.online ? "" : " · sin red"}`} />
          <Fact term="Primera vez" value={when.format(new Date(error.firstAt))} />
          <Fact term="Navegador" value={error.userAgent} />
          {error.details && <Fact term="Datos" value={error.details} mono />}
          {error.stack && (
            <>
              <dt className="text-muted-foreground">Pila</dt>
              <dd className="min-w-0">
                <pre className="max-h-64 overflow-auto rounded-lg bg-card p-2 font-mono text-[0.7rem] leading-relaxed whitespace-pre-wrap break-words">{error.stack}</pre>
              </dd>
            </>
          )}
        </dl>
      </details>
    </li>
  );
}

function Fact({ term, value, mono = false }: { term: string; value: string; mono?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{term}</dt>
      <dd className={cn("min-w-0 break-words text-foreground", mono && "font-mono")}>{value}</dd>
    </>
  );
}
