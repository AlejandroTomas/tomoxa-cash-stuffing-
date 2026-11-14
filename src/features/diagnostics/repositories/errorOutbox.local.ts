import type { ClientError } from "../domain/clientError";

/**
 * Lo que guarda el navegador de este dispositivo (localStorage: se escribe al
 * instante y sobrevive a que Safari cierre la pestaña).
 *
 * - outbox: errores que aún no se suben.
 * - alive: qué pestañas se están viendo ahora (una marca por pestaña). Si al
 *   abrir sigue la de esta pestaña, la vez anterior se cerró sin despedirse.
 * - tab-id (sessionStorage): quién es esta pestaña; sobrevive a que Safari la
 *   recargue, no se comparte con otras pestañas.
 */
const OUTBOX_KEY = "ahorroxa.error-outbox";
const ALIVE_KEY = "ahorroxa.page-alive";
const TAB_KEY = "ahorroxa.tab-id";

export interface AliveMark {
  route: string;
  viewport: string;
  /** Primera vez que se marcó en esta visita (ISO). */
  since: string;
  /** Último latido (ISO). */
  at: string;
}

/** Lo mínimo de `Storage` (en los tests se pasa uno en memoria). */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const readJson = <T>(storage: KeyValueStorage | null, key: string): T | null => {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const writeJson = (storage: KeyValueStorage | null, key: string, value: unknown) => {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Sin espacio o almacenamiento bloqueado (modo privado): se pierde el reporte, la app sigue.
  }
};

/** El almacenamiento del navegador, o `null` en el servidor o si está bloqueado. */
export function browserStorage(kind: "localStorage" | "sessionStorage" = "localStorage"): KeyValueStorage | null {
  try {
    return typeof window === "undefined" ? null : window[kind];
  } catch {
    return null;
  }
}

export type AliveMarks = Record<string, AliveMark>;

export function createOutboxStore(storage: KeyValueStorage | null, session: KeyValueStorage | null, newTabId: () => string) {
  let memoryTabId: string | null = null;
  return {
    /** Esta pestaña (se crea la primera vez). */
    tabId: (): string => {
      try {
        const saved = session?.getItem(TAB_KEY);
        if (saved) return saved;
      } catch {
        // Sin sessionStorage: un id por carga.
      }
      memoryTabId ??= newTabId();
      try {
        session?.setItem(TAB_KEY, memoryTabId);
      } catch {
        // idem
      }
      return memoryTabId;
    },
    read: (): ClientError[] => {
      const list = readJson<unknown>(storage, OUTBOX_KEY);
      return Array.isArray(list) ? (list as ClientError[]) : [];
    },
    write: (reports: readonly ClientError[]) => writeJson(storage, OUTBOX_KEY, reports),
    readAlive: (): AliveMarks => {
      const marks = readJson<unknown>(storage, ALIVE_KEY);
      return marks && typeof marks === "object" && !Array.isArray(marks) && !("route" in marks) ? (marks as AliveMarks) : {};
    },
    writeAlive: (marks: AliveMarks) => writeJson(storage, ALIVE_KEY, marks),
  };
}

export type OutboxStore = ReturnType<typeof createOutboxStore>;
