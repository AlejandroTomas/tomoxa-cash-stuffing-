import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Contenedor de una página: márgenes de 32/16 px y ancho máximo. En el teléfono deja aire al final para la barra inferior y su botón. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pt-6 lg:pb-10 print:p-0", className)}>{children}</div>;
}

interface PageHeaderProps {
  title: ReactNode;
  /** Migas: "Dinero › Movimientos". */
  crumbs?: readonly string[];
  /** "← Movimientos" (una ficha o subpágina). */
  back?: { href: string; label: string };
  /** Línea de contexto bajo el título. */
  description?: ReactNode;
  /** A la derecha, centradas con la línea del título: secundaria(s) y una primaria al final. */
  actions?: ReactNode;
  /** Pestañas de la página (riel segmentado). */
  tabs?: ReactNode;
}

/**
 * Encabezado de página: migas (o regreso), título con sus acciones en la misma
 * fila y, debajo, las pestañas. Una sola acción primaria por vista.
 */
export function PageHeader({ title, crumbs, back, description, actions, tabs }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-2">
      {(back || crumbs?.length) && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {back && (
            <Link href={back.href} className="-ml-1 inline-flex items-center gap-0.5 rounded-md px-1 font-medium text-foreground/80 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <ChevronLeft className="size-3.5" aria-hidden="true" /> {back.label}
            </Link>
          )}
          {crumbs?.length ? <span>{crumbs.join(" › ")}</span> : null}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* Ancho mínimo: si no caben las acciones al lado, bajan a su propia fila (no se aplasta el texto). */}
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-2xl leading-8 font-semibold tracking-tight text-foreground pointer-coarse:text-[1.75rem] lg:text-[1.625rem]">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="no-print flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {tabs && <div className="no-print pt-2">{tabs}</div>}
    </header>
  );
}
