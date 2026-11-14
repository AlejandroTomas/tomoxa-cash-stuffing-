"use client";

import { useState } from "react";
import { motion, useReducedMotion, type Transition } from "framer-motion";
import type { EnvelopePeriodSummary } from "@/features/ledger/domain/envelopePeriod";
import { formatMinor } from "@/features/ledger/domain/money";
import { cn } from "@/lib/utils";
import type { EnvelopeItem } from "../../domain/envelopeView";
import { ENVELOPE_ICONS } from "../envelopeIcons";
import { cardSurface } from "./EnvelopeCard";

interface EnvelopeWalletProps {
  /** Hasta tres sobres asoman de la cartera (el último, al frente). */
  items: readonly EnvelopeItem[];
  summaries: Readonly<Record<string, EnvelopePeriodSummary>>;
  totalMinor: number;
  unassignedMinor: number;
  onSelect: (id: string) => void;
}

/**
 * Lugar de cada tarjeta (de atrás hacia adelante): qué tan abajo descansa y
 * cuánto sube al abrir la cartera. La de atrás siempre sube más que la de
 * enfrente, así el orden de los bordes no se cruza: ninguna tarjeta atraviesa
 * a otra. La capa (z) nunca cambia.
 */
const SLOTS = [
  { bottom: "bottom-[5.5rem]", z: "z-10", open: -56 },
  { bottom: "bottom-[4rem]", z: "z-20", open: -32 },
  { bottom: "bottom-[2.5rem]", z: "z-30", open: -10 },
] as const;

/** Lo que sube la tarjeta señalada (la sacas un poco de la bolsa, sin pasar a la de enfrente). */
const LIFT = 14;

const spring: Transition = { type: "spring", stiffness: 320, damping: 28, mass: 0.9 };

/**
 * Cartera: tu dinero en la bolsa y los sobres con más saldo asomando. Al pasar
 * el cursor (o con el teclado) se abre: las tarjetas suben en escalera; la
 * señalada sube un poco más. Un clic elige el sobre. Los montos siempre se ven.
 */
export function EnvelopeWallet({ items, summaries, totalMinor, unassignedMinor, onSelect }: EnvelopeWalletProps) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [lifted, setLifted] = useState<string | null>(null);
  const [entered, setEntered] = useState(false);
  const shown = items.slice(-SLOTS.length);

  return (
    <div
      className="relative h-[14.5rem] w-[17.5rem] shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        setOpen(false);
        setLifted(null);
      }}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setLifted(null);
        }
      }}
    >
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[12.5rem] rounded-3xl bg-wallet shadow-[inset_0_24px_34px_rgb(0_0_0/0.35),inset_0_4px_14px_rgb(0_0_0/0.4)]" />

      {shown.map((item, index) => {
        const slot = SLOTS[index + SLOTS.length - shown.length];
        const Icon = ENVELOPE_ICONS[item.icon];
        const summary = summaries[item.id];
        const y = (open ? slot.open : 0) - (lifted === item.id ? LIFT : 0);
        return (
          <motion.button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            onMouseEnter={() => setLifted(item.id)}
            onMouseLeave={() => setLifted((current) => (current === item.id ? null : current))}
            onFocus={() => setLifted(item.id)}
            initial={reduce ? false : { y: -90, opacity: 0 }}
            animate={{ y, opacity: 1 }}
            transition={reduce ? { duration: 0 } : entered ? spring : { ...spring, delay: 0.12 * (index + 1) }}
            onAnimationComplete={() => index === shown.length - 1 && setEntered(true)}
            style={cardSurface(item.color)}
            className={cn(
              "absolute left-2.5 flex h-[8.75rem] w-[16.25rem] flex-col justify-between rounded-2xl p-4 text-left outline-offset-2 focus-visible:outline-[3px] focus-visible:outline-ring",
              slot.bottom,
              slot.z,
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
