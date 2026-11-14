"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { EnvelopePeriodSummary } from "@/features/ledger/domain/envelopePeriod";
import { formatMinor } from "@/features/ledger/domain/money";
import { cn } from "@/lib/utils";
import type { EnvelopeItem } from "../../domain/envelopeView";
import { ENVELOPE_ICONS } from "../envelopeIcons";
import { cardSurface } from "./EnvelopeCard";

interface EnvelopeWalletProps {
  /** Hasta tres sobres asoman de la cartera (el primero, hasta atrás). */
  items: readonly EnvelopeItem[];
  summaries: Readonly<Record<string, EnvelopePeriodSummary>>;
  totalMinor: number;
  unassignedMinor: number;
  onSelect: (id: string) => void;
}

/** Posición de cada tarjeta: asomada en reposo y en abanico al pasar el cursor. */
const SLOTS = [
  { rest: "bottom-[5.6rem] z-10", fan: "group-hover/wallet:-translate-y-14 group-hover/wallet:-rotate-3 group-focus-within/wallet:-translate-y-14 group-focus-within/wallet:-rotate-3" },
  { rest: "bottom-[4rem] z-20", fan: "group-hover/wallet:-translate-y-8 group-hover/wallet:rotate-2 group-focus-within/wallet:-translate-y-8 group-focus-within/wallet:rotate-2" },
  { rest: "bottom-[2.5rem] z-30", fan: "group-hover/wallet:-translate-y-2.5 group-focus-within/wallet:-translate-y-2.5" },
] as const;

/**
 * Cartera: tu dinero en la bolsa y los sobres con más saldo asomando. Al pasar
 * el cursor se abren en abanico; un clic elige el sobre. Los montos siempre se ven.
 */
export function EnvelopeWallet({ items, summaries, totalMinor, unassignedMinor, onSelect }: EnvelopeWalletProps) {
  const reduce = useReducedMotion();
  const shown = items.slice(0, SLOTS.length);
  return (
    <div className="group/wallet relative h-[14.5rem] w-[17.5rem] shrink-0 transition-transform duration-300 hover:-translate-y-1 motion-reduce:transform-none">
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[12.5rem] rounded-3xl bg-wallet shadow-[inset_0_24px_34px_rgb(0_0_0/0.35),inset_0_4px_14px_rgb(0_0_0/0.4)]" />

      {shown.map((item, index) => {
        const slot = SLOTS[index + SLOTS.length - shown.length];
        const Icon = ENVELOPE_ICONS[item.icon];
        const summary = summaries[item.id];
        return (
          <motion.button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            initial={reduce ? false : { y: -90, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.1 * (index + 1), ease: [0.2, 0.8, 0.2, 1] }}
            style={cardSurface(item.color)}
            className={cn(
              "absolute left-2.5 flex h-[8.75rem] w-[16.25rem] flex-col justify-between rounded-2xl p-4 text-left",
              "transition-transform duration-500 [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)] hover:z-50! hover:scale-[1.04] focus-visible:z-50! focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
              slot.rest,
              !reduce && slot.fan,
            )}
          >
            <span className="flex items-center justify-between gap-3 text-xs font-semibold tracking-[0.06em] uppercase">
              <span className="flex min-w-0 items-center gap-2">
                <Icon className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="truncate">{item.name}</span>
              </span>
              <span className="tabular-nums">{summary ? formatMinor(summary.closingMinor) : ""}</span>
            </span>
            <span className="text-[0.7rem] opacity-80">Toca para ver el sobre</span>
          </motion.button>
        );
      })}

      {/* La bolsa: tapa la parte baja de las tarjetas. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 h-40 drop-shadow-[0_16px_24px_rgb(10_20_50/0.35)]">
        <svg viewBox="0 0 280 160" fill="none" aria-hidden="true" className="absolute inset-0 size-full">
          <path
            d="M 0 20 C 0 10, 5 10, 10 10 C 20 10, 25 25, 40 25 L 240 25 C 255 25, 260 10, 270 10 C 275 10, 280 10, 280 20 L 280 120 C 280 155, 260 160, 240 160 L 40 160 C 20 160, 0 155, 0 120 Z"
            className="fill-wallet"
          />
          <path
            d="M 8 22 C 8 16, 12 16, 15 16 C 23 16, 27 29, 40 29 L 240 29 C 253 29, 257 16, 265 16 C 268 16, 272 16, 272 22 L 272 120 C 272 150, 255 152, 240 152 L 40 152 C 25 152, 8 152, 8 120 Z"
            className="stroke-wallet-muted"
            strokeOpacity={0.35}
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
        </svg>
        <div className="relative flex h-full flex-col items-center justify-center gap-1 pt-6 text-center">
          <span className="text-[0.7rem] font-medium tracking-[0.08em] text-wallet-muted uppercase">Tu dinero</span>
          <span className="text-2xl font-semibold tracking-tight text-wallet-foreground tabular-nums">{formatMinor(totalMinor)}</span>
          <span className="text-xs text-wallet-muted tabular-nums">Sin repartir {formatMinor(unassignedMinor)}</span>
        </div>
      </div>
    </div>
  );
}
