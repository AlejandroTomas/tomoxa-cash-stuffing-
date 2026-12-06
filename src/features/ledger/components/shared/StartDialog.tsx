"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CloudUpload, Sparkles, Upload, Wallet } from "lucide-react";
import { AhorroxaMark } from "@/components/brand/AhorroxaMark";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/core/toast";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { cn } from "@/lib/utils";
import { findLocalLedger, importLedger, startLedger, uploadLocalLedger } from "../../ledgerSlice";
import { selectLedgerNeedsStart } from "../../selector";

/**
 * El libro compartido todavía no existe: ¿empezar de cero, explorar con el
 * ejemplo, subir lo que quedó en este navegador (versión sin servidor) o cargar
 * un respaldo? No se cierra sin elegir. Después se cambia en Ajustes.
 */
export function StartDialog() {
  const dispatch = useAppDispatch();
  const open = useAppSelector(selectLedgerNeedsStart);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<{ movements: number; envelopes: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    void dispatch(findLocalLedger())
      .unwrap()
      .then(setLocal)
      .catch(() => setLocal(null));
  }, [open, dispatch]);

  const run = async (task: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await task();
      toast.success(done);
    } catch {
      // El middleware ya mostró el error.
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    await run(async () => dispatch(importLedger(await file.text())).unwrap(), "Respaldo cargado. Tu libro está listo.");
  };

  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        className="gap-5 rounded-2xl p-6 shadow-float sm:max-w-md"
      >
        <DialogHeader className="items-center text-center sm:text-center">
          <AhorroxaMark className="mb-1 size-14" />
          <DialogTitle className="text-xl tracking-tight">Empecemos tu libro</DialogTitle>
          <DialogDescription>Es el mismo para todos tus dispositivos y para quien lo comparte contigo. ¿Cómo quieres empezar?</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2.5">
          {local && (
            <Choice
              icon={<CloudUpload />}
              title="Subir lo de este navegador"
              text={`Encontramos ${local.movements} movimientos guardados aquí. Súbelos para verlos en todos lados (tus sobres pasan a ser categorías).`}
              disabled={busy}
              primary
              onClick={() => void run(() => dispatch(uploadLocalLedger(new Date().toISOString())).unwrap(), "Listo: tu libro ya está en línea.")}
            />
          )}
          <Choice
            icon={<Wallet />}
            title="Empezar de cero"
            text="Efectivo y débito en $0, categorías básicas y un apartado de Ahorros. Registra lo que tienes hoy como ingreso."
            disabled={busy}
            primary={!local}
            onClick={() => void run(() => dispatch(startLedger("empty")).unwrap(), "Listo. Registra lo que tienes hoy en efectivo y en débito.")}
          />
          <Choice
            icon={<Sparkles />}
            title="Explorar con un ejemplo"
            text="Tres semanas de movimientos inventados. Puedes empezar de cero después en Ajustes."
            disabled={busy}
            onClick={() => void run(() => dispatch(startLedger("sample")).unwrap(), "Estos son datos de ejemplo. Juega con ellos sin miedo.")}
          />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="mx-auto flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
        >
          <Upload className="size-4" aria-hidden="true" /> ¿Tienes un respaldo? Cárgalo
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => void onFile(event.target.files?.[0])} />
      </DialogContent>
    </Dialog>
  );
}

function Choice({ icon, title, text, primary, disabled, onClick }: { icon: ReactNode; title: string; text: string; primary?: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex items-start gap-4 rounded-xl p-4 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-wait disabled:opacity-60 [&_svg]:size-5",
        primary ? "bg-primary/10 hover:bg-primary/15" : "bg-fill hover:bg-fill-strong",
      )}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", primary ? "bg-primary text-primary-foreground" : "bg-card text-foreground")} aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}
