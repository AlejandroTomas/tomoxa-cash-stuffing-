"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Cómo se ve la sección Sobres: lista (por defecto) o el organizador 3D (opcional). */
export type EnvelopesView = "list" | "3d";

const STORAGE_KEY = "ahorroxa.envelopes-view";
const CHANGE_EVENT = "ahorroxa:envelopes-view";
/** Sin almacenamiento (modo privado, bloqueado), la preferencia vive en memoria hasta recargar. */
let memory: EnvelopesView | null = null;

function read(): EnvelopesView {
  if (memory) return memory;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "3d" ? "3d" : "list";
  } catch {
    return "list";
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * Vista elegida por quien mira (preferencia de este navegador, no dato del
 * libro). En el servidor y la hidratación es "list": la escena 3D solo se carga
 * si se elige.
 */
export function useEnvelopesView() {
  const view = useSyncExternalStore<EnvelopesView>(subscribe, read, () => "list");
  const setView = useCallback((next: EnvelopesView) => {
    memory = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      memory = null;
    } catch {
      // Se queda en memoria.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return { view, setView };
}
