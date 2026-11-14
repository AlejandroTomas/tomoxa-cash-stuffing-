"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowLeftRight, Plus, Receipt } from "lucide-react";
import { Page, PageHeader } from "@/components/shell/Page";
import { SegmentedControl } from "@/components/shell/SegmentedControl";
import { Button } from "@/components/ui/button";
import { toast } from "@/core/toast";
import { useLedgerActions } from "@/features/ledger/components/shared/ledgerActions";
import type { BudgetPeriod } from "@/features/ledger/domain/types";
import type { EnvelopeItem } from "../domain/envelopeView";
import { EditEnvelopeDialog } from "./EditEnvelopeDialog";
import { EnvelopesList } from "./list/EnvelopesList";
import { useEnvelopesPeriod, useEnvelopesView, type EnvelopesView } from "./useEnvelopesView";
import { useLedgerData } from "./useLedgerData";

// La escena 3D (Three.js + GSAP) solo se descarga si se elige esa vista.
const OrganizerExperience = dynamic(() => import("./OrganizerExperience").then((module) => module.OrganizerExperience), {
  ssr: false,
  loading: () => <p className="py-16 text-center text-sm text-muted-foreground">Preparando la vista 3D…</p>,
});

const PERIOD_OPTIONS = [
  { value: "week", label: "Semana" },
  { value: "fortnight", label: "Quincena" },
  { value: "month", label: "Mes" },
] as const satisfies readonly { value: BudgetPeriod; label: string }[];

const VIEW_OPTIONS = [
  { value: "list", label: "Lista" },
  { value: "3d", label: "3D" },
] as const satisfies readonly { value: EnvelopesView; label: string }[];

/**
 * Sección "Sobres": la lista con el detalle de cada sobre (por defecto) o, si
 * quien mira lo elige, el organizador 3D. La preferencia se guarda en este navegador.
 */
export function EnvelopesSection() {
  const { view, setView } = useEnvelopesView();
  const { period, setPeriod } = useEnvelopesPeriod();
  const { openMove, openRecord } = useLedgerActions();
  const { envelopes, saveStyle, createEnvelope } = useLedgerData();
  /** Sobre a editar; "new" = crear uno. */
  const [editing, setEditing] = useState<EnvelopeItem | "new" | null>(null);
  const editingItem = editing === "new" ? null : editing;
  const otherNames = useMemo(() => envelopes.filter((envelope) => envelope.id !== editingItem?.id).map((envelope) => envelope.name), [envelopes, editingItem]);

  const header = (
    <PageHeader
      crumbs={["Dinero"]}
      title="Sobres"
      description="Para qué es cada peso: cuánto apartaste, cuánto gastaste y cuánto te queda."
      actions={
        view === "list" ? (
          <>
            <Button variant="outline" className="rounded-lg" aria-label="Nuevo sobre" onClick={() => setEditing("new")}>
              <Plus /> <span className="hidden sm:inline">Nuevo sobre</span>
            </Button>
            <Button variant="outline" className="rounded-lg" onClick={() => openMove()}>
              <ArrowLeftRight />
              <span>
                Mover<span className="hidden sm:inline"> dinero</span>
              </span>
            </Button>
            <Button className="rounded-lg" onClick={() => openRecord({ kind: "expense" })}>
              <Receipt />
              <span>
                Registrar<span className="hidden sm:inline"> gasto</span>
              </span>
            </Button>
          </>
        ) : undefined
      }
      tabs={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl label="Periodo de la cuenta" value={period} onChange={setPeriod} options={PERIOD_OPTIONS} />
          <SegmentedControl size="sm" label="Vista de sobres" value={view} onChange={setView} options={VIEW_OPTIONS} />
        </div>
      }
    />
  );

  if (view === "3d") {
    // Encabezado de una línea: la escena necesita todo el alto posible.
    return (
      <div className="flex min-h-full flex-col lg:h-full">
        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Sobres</h1>
          <SegmentedControl size="sm" label="Vista de sobres" value={view} onChange={setView} options={VIEW_OPTIONS} />
        </div>
        <div className="relative min-h-0 flex-1">
          <OrganizerExperience />
        </div>
      </div>
    );
  }

  return (
    <Page>
      {header}
      <EnvelopesList period={period} onEdit={setEditing} onCreate={() => setEditing("new")} />
      <EditEnvelopeDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editingItem}
        otherNames={otherNames}
        usedColors={envelopes.map((envelope) => envelope.color)}
        centered
        onPreview={() => undefined}
        onSave={(style) => {
          const saving = editingItem ? saveStyle(editingItem.id, style).then(() => toast.success(`Guardado: ${style.name}.`)) : createEnvelope(style).then((created) => toast.success(`Listo: ${created.name}.`));
          // Los errores del libro ya se muestran solos (middleware).
          void saving.catch(() => undefined);
        }}
      />
    </Page>
  );
}
