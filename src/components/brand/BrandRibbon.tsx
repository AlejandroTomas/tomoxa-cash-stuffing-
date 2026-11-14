import { cn } from "@/lib/utils";

/**
 * Cinta arcoíris de la marca (como la del inicio de Stripe): una banda diagonal
 * con el degradado eléctrico, difuminada y con textura de hilos, que se
 * desvanece hacia abajo. Solo decora: no recibe clics ni la leen los lectores
 * de pantalla.
 */
export function BrandRibbon({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute overflow-hidden [mask-image:linear-gradient(to_bottom,black_35%,transparent)]", className)}>
      <div className="absolute -top-[40%] right-[-6%] h-[180%] w-[min(42%,34rem)] rotate-[24deg] opacity-60 dark:opacity-40">
        <div className="absolute inset-0 bg-gradient-brand blur-2xl" />
        <div className="absolute inset-[12%] bg-gradient-brand opacity-90 blur-md" />
        {/* Hilos: líneas finas que dan la textura de seda. */}
        <div className="absolute inset-[12%] bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.28)_0_1px,transparent_1px_7px)] mix-blend-soft-light" />
      </div>
    </div>
  );
}
