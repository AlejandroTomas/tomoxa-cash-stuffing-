"use client";

import * as React from "react";
import { Drawer as DrawerPrimitive } from "vaul";

import { cn } from "@/lib/utils";

/**
 * `repositionInputs={false}`: el ajuste al teclado de vaul ADIVINA si el teclado
 * está abierto —invierte una bandera cada vez que la altura visible cambia más
 * de 60 px— en vez de medirlo. Al pasar de un campo a otro con teclados de
 * distinta altura (texto → numérico, o la barra de sugerencias) la bandera se
 * desfasaba: una vez bien, la siguiente la hoja encogida con un hueco blanco
 * encima del teclado. El ajuste lo hace `useKeyboardInset`, midiendo.
 */
function Drawer({
  repositionInputs = false,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Root>) {
  return <DrawerPrimitive.Root data-slot="drawer" repositionInputs={repositionInputs} {...props} />;
}

/** Menos que esto es la barra de Safari que se muestra u oculta, no un teclado. */
const KEYBOARD_THRESHOLD = 80;

/**
 * Lo que tapa el teclado, MEDIDO con `visualViewport` en cada cambio (sin
 * estado acumulado que se pueda desfasar): la hoja se apoya justo encima del
 * teclado y nunca es más alta que lo que queda visible.
 */
function useKeyboardInset(): { bottom: number; height: number } | null {
  const [inset, setInset] = React.useState<{ bottom: number; height: number } | null>(null);

  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Lo que queda por debajo de la zona visible, en coordenadas del
        // viewport de diseño (las de un elemento `fixed`).
        const bottom = Math.max(0, Math.round(window.innerHeight - (vv.offsetTop + vv.height)));
        setInset((prev) => {
          if (bottom < KEYBOARD_THRESHOLD) return prev === null ? prev : null;
          const height = Math.round(vv.height);
          return prev && prev.bottom === bottom && prev.height === height ? prev : { bottom, height };
        });
      });
    };
    measure();
    vv.addEventListener("resize", measure);
    vv.addEventListener("scroll", measure);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", measure);
      vv.removeEventListener("scroll", measure);
    };
  }, []);

  return inset;
}

const isTextField = (el: EventTarget | null): el is HTMLElement =>
  el instanceof HTMLElement &&
  (el.isContentEditable ||
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement &&
      !["checkbox", "radio", "range", "color", "file", "button", "submit", "reset"].includes(el.type)));

/** Desplaza lo mínimo el área con scroll de la hoja para que se vea `field`. */
function revealInSheet(field: HTMLElement) {
  let area = field.parentElement;
  while (area && area.getAttribute("data-slot") !== "drawer-content" && !(area.scrollHeight > area.clientHeight && /auto|scroll/.test(getComputedStyle(area).overflowY))) {
    area = area.parentElement;
  }
  if (!area || area.getAttribute("data-slot") === "drawer-content") return;
  const box = area.getBoundingClientRect();
  const rect = field.getBoundingClientRect();
  const margin = 16;
  if (rect.bottom > box.bottom - margin) area.scrollTop += rect.bottom - box.bottom + margin;
  else if (rect.top < box.top + margin) area.scrollTop -= box.top + margin - rect.top;
}

function DrawerTrigger({
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Trigger>) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerPortal({
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Portal>) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

function DrawerClose({
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Close>) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

function DrawerOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Overlay>) {
  return (
    <DrawerPrimitive.Overlay
      data-slot="drawer-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        className,
      )}
      {...props}
    />
  );
}

function DrawerContent({
  className,
  overlayClassName,
  children,
  style,
  onFocus,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Content> & {
  /** Para subir el fondo junto con la hoja (p. ej. sobre una barra fija con z alto). */
  overlayClassName?: string;
}) {
  const keyboard = useKeyboardInset();
  return (
    <DrawerPortal data-slot="drawer-portal">
      <DrawerOverlay className={overlayClassName} />
      <DrawerPrimitive.Content
        data-slot="drawer-content"
        className={cn(
          "group/drawer-content fixed inset-x-0 bottom-0 z-50 flex h-auto max-h-[92dvh] flex-col rounded-t-2xl border-t border-border bg-card outline-none",
          className,
        )}
        style={
          keyboard
            ? { ...style, bottom: keyboard.bottom, maxHeight: keyboard.height - 8 }
            : style
        }
        onFocus={(e) => {
          onFocus?.(e);
          // El campo enfocado, a la vista DENTRO de la hoja (que se encoge con el
          // teclado). Solo se mueve el área con scroll de la hoja, comparando
          // posiciones contra ella: `scrollIntoView` también movía la página y,
          // si la hoja aún venía subiendo (transform), la mandaba hasta abajo.
          const field = e.target;
          if (!isTextField(field)) return;
          window.setTimeout(() => revealInSheet(field), 300);
        }}
        {...props}
      >
        {/* Handle para arrastrar */}
        <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/30" />
        {children}
      </DrawerPrimitive.Content>
    </DrawerPortal>
  );
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-1.5 p-4", className)}
      {...props}
    />
  );
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

function DrawerTitle({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Title>) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-lg font-semibold text-foreground", className)}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Description>) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
};
