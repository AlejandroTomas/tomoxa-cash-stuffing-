"use client";

import { useEffect, useRef, useState } from "react";
import { CloudUpload, Download, Eraser, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/core/toast";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import { useToday } from "@/hooks/useToday";
import { showDialog } from "@/utils/dialogService";
import { backupFileName } from "../../domain/backup";
import { exportLedger, findLocalLedger, importLedger, startLedger, uploadLocalLedger } from "../../ledgerSlice";

/**
 * Descargar el libro, reemplazarlo con un respaldo, subir el libro que quedó en
 * este navegador (versión sin servidor), empezar de cero o volver al ejemplo.
 */
export function BackupSection() {
  const dispatch = useAppDispatch();
  const fileRef = useRef<HTMLInputElement>(null);
  const today = useToday();
  // El libro de la versión anterior guardado en este navegador (si hay).
  const [local, setLocal] = useState<{ movements: number; envelopes: number } | null>(null);

  useEffect(() => {
    void dispatch(findLocalLedger())
      .unwrap()
      .then(setLocal)
      .catch(() => setLocal(null));
  }, [dispatch]);

  const download = async () => {
    try {
      const backup = await dispatch(exportLedger()).unwrap();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = backupFileName(today);
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Respaldo descargado: ${backup.movements.length} movimientos.`);
    } catch {
      // El middleware ya mostró el error.
    }
  };

  const replaceWith = (title: string, message: string, confirmText: string, task: () => Promise<unknown>, done: string) =>
    showDialog({
      type: "warning",
      title,
      message,
      confirmText,
      cancelText: "Cancelar",
      onConfirm: () => {
        void (async () => {
          try {
            await task();
            toast.success(done);
          } catch {
            // El middleware ya mostró el error.
          }
        })();
      },
    });

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const text = await file.text();
    replaceWith(
      "¿Reemplazar todo con este respaldo?",
      `Se cambiarán las cuentas, categorías, apartados y movimientos del libro compartido (para todos) por los de "${file.name}". Si es un respaldo de la versión de sobres, se convierte solo. Si quieres conservar lo actual, descarga antes un respaldo.`,
      "Reemplazar",
      () => dispatch(importLedger(text)).unwrap(),
      "Respaldo importado.",
    );
  };

  return (
    <section aria-labelledby="backup-title" className="space-y-3">
      <div>
        <h3 id="backup-title" className="text-sm font-medium text-muted-foreground">
          Respaldo
        </h3>
        <p className="text-xs text-muted-foreground">Tu libro vive en línea y se comparte entre tus dispositivos. Descarga un respaldo de vez en cuando para tener una copia tuya.</p>
      </div>
      {local && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-fill px-4 py-3 text-sm">
          <CloudUpload className="size-4 text-muted-foreground" aria-hidden="true" />
          <p className="min-w-0 flex-1">
            En este navegador quedó tu libro de la versión anterior: <span className="font-medium tabular-nums">{local.movements} movimientos</span>.
          </p>
          <Button
            type="button"
            size="sm"
            className="rounded-lg"
            onClick={() =>
              replaceWith(
                "¿Subir el libro de este navegador?",
                `Se reemplaza el libro en línea (para todos) por los ${local.movements} movimientos guardados aquí; sus sobres pasan a ser categorías. Si ya registraste algo en línea, descarga antes un respaldo.`,
                "Subir y reemplazar",
                () => dispatch(uploadLocalLedger(new Date().toISOString())).unwrap(),
                "Listo: tu libro ya está en línea.",
              )
            }
          >
            <CloudUpload /> Subir lo de este navegador
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" className="rounded-lg" onClick={() => void download()}>
          <Download /> Descargar
        </Button>
        <Button type="button" size="sm" variant="outline" className="rounded-lg" onClick={() => fileRef.current?.click()}>
          <Upload /> Importar
        </Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => void onFile(event.target.files?.[0])} />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() =>
            replaceWith(
              "¿Empezar de cero?",
              "Se borran las cuentas, categorías, apartados, movimientos, ingresos y pagos programados del libro compartido (para todos). Quedan efectivo y débito en $0 y las categorías básicas. No se puede deshacer (salvo con un respaldo).",
              "Empezar de cero",
              () => dispatch(startLedger("empty")).unwrap(),
              "Empezaste de cero. Registra lo que tienes hoy en efectivo y en débito.",
            )
          }
        >
          <Eraser /> Empezar de cero
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() =>
            replaceWith(
              "¿Restablecer los datos de ejemplo?",
              "Se borra todo el libro compartido (para todos) y vuelven los datos de ejemplo. No se puede deshacer (salvo con un respaldo).",
              "Restablecer",
              () => dispatch(startLedger("sample")).unwrap(),
              "Volviste a los datos de ejemplo.",
            )
          }
        >
          <RotateCcw /> Restablecer ejemplo
        </Button>
      </div>
    </section>
  );
}
