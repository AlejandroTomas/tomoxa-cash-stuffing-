"use client";

import type { RefObject } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

interface BrandRibbonProps {
  /** Contenedor que se desplaza: la cinta se mueve un poco con él (paralaje). Sin él, queda quieta. */
  scrollRef?: RefObject<HTMLElement | null>;
  className?: string;
}

/**
 * Cinta arcoíris de la marca (como la de Stripe) que atraviesa toda la ventana
 * en diagonal: entra por la esquina de arriba a la derecha y sale por el menú,
 * abajo a la izquierda, detrás de la barra y del contenido. Es fija: al desplazarte
 * el contenido pasa por encima y la cinta sigue ahí, con un leve paralaje.
 * Solo decora: no recibe clics ni la leen los lectores de pantalla.
 *
 * En teléfono va ligera: una sola capa con bordes suaves por máscara, sin
 * `blur` ni mezcla ni paralaje. Los desenfoques de una capa del alto de dos
 * pantallas se comen la memoria de la GPU y Safari en un iPhone de 4 GB cierra
 * la pestaña al desplazarse ("Ocurrió un problema varias veces").
 */
export function BrandRibbon({ scrollRef, className }: BrandRibbonProps) {
  const reduce = useReducedMotion();
  const desktop = useIsDesktop();
  const { scrollY } = useScroll(scrollRef ? { container: scrollRef } : undefined);
  const drift = useTransform(scrollY, [0, 2400], [0, -220], { clamp: true });
  const y = reduce || !scrollRef || !desktop ? 0 : drift;

  return (
    <div aria-hidden="true" className={cn("pointer-events-none fixed inset-0 -z-10 overflow-hidden print:hidden", className)}>
      <motion.div style={{ y }} className="absolute top-[-45%] left-1/2 h-[190%] w-[max(22rem,34vw)] -translate-x-1/2 rotate-[34deg] lg:left-[54%] lg:rotate-[48deg]">
        {/* Teléfono: una capa, los bordes se desvanecen con una máscara (sin filtros). */}
        <div className="absolute inset-0 bg-gradient-brand-flow opacity-40 [mask-image:linear-gradient(90deg,transparent,#000_32%,#000_68%,transparent)] lg:hidden dark:opacity-30" />
        {/* Computadora — resplandor amplio y suave: tiñe sin estorbar la lectura. */}
        <div className="absolute inset-0 hidden bg-gradient-brand-flow opacity-30 blur-3xl lg:block dark:opacity-25" />
        {/* Núcleo más intenso. */}
        <div className="absolute inset-y-0 left-[30%] hidden w-[40%] bg-gradient-brand-flow opacity-45 blur-2xl lg:block dark:opacity-35" />
        {/* Hilos finos que dan la textura de seda. */}
        <div className="absolute inset-y-0 left-[30%] hidden w-[40%] bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.22)_0_1px,transparent_1px_8px)] opacity-60 mix-blend-soft-light lg:block" />
      </motion.div>
    </div>
  );
}
