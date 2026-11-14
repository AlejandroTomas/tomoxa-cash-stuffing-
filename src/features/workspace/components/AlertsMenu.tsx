"use client";

import Link from "next/link";
import { Bell, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { LedgerAlert } from "@/features/ledger/domain/alerts";
import { cn } from "@/lib/utils";

const TONE_DOT: Record<LedgerAlert["tone"], string> = { danger: "bg-destructive", warning: "bg-warning", info: "bg-info" };

/** Campana de la barra superior: lo pendiente del libro, cada uno con su destino. */
export function AlertsMenu({ alerts }: { alerts: readonly LedgerAlert[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-lg" aria-label={alerts.length ? `Avisos: ${alerts.length} pendientes` : "Avisos"}>
          <Bell className="size-5" strokeWidth={1.75} />
          {alerts.length > 0 && <span aria-hidden="true" className="absolute top-2 right-2 size-2 rounded-full bg-primary ring-2 ring-card" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,360px)] rounded-2xl p-0 shadow-float">
        <p className="border-b border-divider px-4 py-3 text-sm font-semibold">Pendientes</p>
        {alerts.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-success" aria-hidden="true" /> Todo al día.
          </p>
        ) : (
          <ul className="max-h-[60dvh] overflow-y-auto py-1">
            {alerts.map((alert) => (
              <li key={alert.id}>
                <Link href={alert.href} className="flex gap-3 px-4 py-2.5 outline-none hover:bg-fill focus-visible:bg-fill">
                  <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_DOT[alert.tone])} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">{alert.title}</span>
                    <span className="block text-xs text-muted-foreground">{alert.detail}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
