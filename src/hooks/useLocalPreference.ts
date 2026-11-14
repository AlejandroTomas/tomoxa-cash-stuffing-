"use client";

import { useCallback, useSyncExternalStore } from "react";

const CHANGE_EVENT = "ahorroxa:preference";
/** Si el navegador no deja guardar (modo privado, almacenamiento bloqueado), la preferencia vive en memoria hasta recargar. */
const memory = new Map<string, string>();

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  let value = memory.get(key) ?? null;
  if (value === null) {
    try {
      value = window.localStorage.getItem(key);
    } catch {
      value = null;
    }
  }
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * Una preferencia de quien mira, guardada en este navegador (vista, periodo…).
 * No es dato del libro. En el servidor y la hidratación vale `fallback`.
 * `allowed` debe ser estable (una constante del módulo).
 */
export function useLocalPreference<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (next: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key, allowed, fallback),
    () => fallback,
  );
  const setValue = useCallback(
    (next: T) => {
      memory.set(key, next);
      try {
        window.localStorage.setItem(key, next);
        memory.delete(key);
      } catch {
        // Se queda en memoria.
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [key],
  );
  return [value, setValue];
}
