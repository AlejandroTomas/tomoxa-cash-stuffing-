import { newId as defaultNewId } from "@/utils/newId";
import { clip, detailsText, fingerprint, LIMITS, type ClientError, type ClientErrorInput, type DeviceSnapshot } from "../domain/clientError";
import { diagnosticsApiRepository } from "../repositories/diagnostics.api";
import { browserStorage, createOutboxStore, type AliveMark, type OutboxStore } from "../repositories/errorOutbox.local";

/** Un reporte igual dentro de esta ventana se suma al anterior (×N) en vez de duplicarse. */
export const DEDUPE_MS = 10 * 60_000;
/** Tope de pendientes en el teléfono: si no hay red mucho tiempo, se quedan los más nuevos. */
export const MAX_PENDING = 40;
/** Cuántos se suben por petición. */
export const BATCH_SIZE = 25;
/** Cada cuánto late una pestaña que se ve (lo usa `ErrorReporter`). */
export const BEAT_MS = 10_000;
/** La marca de otra pestaña sin latir este tiempo es de una pestaña que murió. */
export const STALE_MS = 3 * BEAT_MS;

interface Deps {
  store: OutboxStore;
  send: (reports: readonly ClientError[]) => Promise<unknown>;
  now: () => Date;
  newId: () => string;
  device: () => DeviceSnapshot;
}

/** Dónde, cuándo y con qué está la página ahora. */
export function currentDevice(): DeviceSnapshot {
  if (typeof window === "undefined") return { route: "", userAgent: "", viewport: "", online: true };
  return {
    route: window.location.pathname,
    userAgent: clip(navigator.userAgent, LIMITS.userAgent) ?? "",
    viewport: `${window.innerWidth}×${window.innerHeight} @${Math.round(window.devicePixelRatio * 100) / 100}`,
    online: navigator.onLine,
  };
}

/**
 * Outbox de errores: cada error se guarda primero en el dispositivo (nunca se
 * pierde por falta de red) y `flush` lo sube cuando se puede. Nada de esto
 * lanza ni llama a `reportError`: un fallo aquí no puede generar otro reporte.
 */
export function createErrorOutbox({ store, send, now, newId, device }: Deps) {
  let flushing: Promise<number> | null = null;

  const capture = (input: ClientErrorInput, overrides: Partial<DeviceSnapshot> = {}): void => {
    try {
      const at = now().toISOString();
      const snapshot = { ...device(), ...overrides };
      const report: ClientError = {
        id: newId(),
        kind: input.kind,
        context: clip(input.context, LIMITS.short) ?? "",
        name: clip(input.name, LIMITS.short) ?? "",
        message: clip(input.message, LIMITS.message) ?? "",
        stack: clip(input.stack, LIMITS.stack),
        code: clip(input.code, LIMITS.short),
        debugMessage: clip(input.debugMessage, LIMITS.message),
        details: detailsText(input.details),
        route: clip(snapshot.route, LIMITS.short) ?? "",
        userAgent: snapshot.userAgent,
        viewport: snapshot.viewport,
        online: snapshot.online,
        count: 1,
        firstAt: at,
        lastAt: at,
      };
      const pending = store.read();
      const key = fingerprint(report);
      const same = pending.find((item) => fingerprint(item) === key && now().getTime() - Date.parse(item.lastAt) < DEDUPE_MS);
      if (same) {
        same.count += 1;
        same.lastAt = at;
        store.write(pending);
      } else {
        store.write([...pending, report].slice(-MAX_PENDING));
      }
    } catch {
      // El registro de errores nunca rompe la app.
    }
  };

  const sendPending = async (): Promise<number> => {
    let sent = 0;
    for (;;) {
      const batch = store.read().slice(0, BATCH_SIZE);
      if (batch.length === 0) return sent;
      try {
        await send(batch);
      } catch {
        return sent; // Sin red o sin sesión: se queda para la siguiente.
      }
      const delivered = new Map(batch.map((item) => [item.id, item.lastAt]));
      // Lo que se repitió mientras subía (cambió `lastAt`) se queda para volver a subirse con su nueva cuenta.
      const rest = store.read().filter((item) => delivered.get(item.id) !== item.lastAt);
      store.write(rest);
      sent += batch.length;
      if (rest.some((item) => delivered.has(item.id))) return sent;
    }
  };

  return {
    capture,

    pending: (): number => store.read().length,

    /** Sube los pendientes. Devuelve cuántos subió; si ya está subiendo, espera a esa misma subida. */
    flush(): Promise<number> {
      flushing ??= sendPending().finally(() => {
        flushing = null;
      });
      return flushing;
    },

    /** Latido mientras la página se ve: si el proceso muere, la marca de esta pestaña se queda. */
    markAlive(): void {
      const at = now().toISOString();
      const snapshot = device();
      const marks = store.readAlive();
      const tab = store.tabId();
      marks[tab] = { route: snapshot.route, viewport: snapshot.viewport, since: marks[tab]?.since ?? at, at };
      store.writeAlive(marks);
    },

    /** La página se oculta o se cierra de forma normal. */
    markClean(): void {
      const marks = store.readAlive();
      const tab = store.tabId();
      if (!(tab in marks)) return;
      delete marks[tab];
      store.writeAlive(marks);
    },

    /**
     * Al abrir: si quedó la marca de esta pestaña, la visita anterior murió
     * mientras se veía (en iPhone casi siempre es Safari sin memoria). Se
     * registra con la ruta y la ventana de entonces. También revisa las demás.
     */
    checkPreviousCrash(): void {
      const marks = store.readAlive();
      const own = marks[store.tabId()];
      if (own) {
        delete marks[store.tabId()];
        store.writeAlive(marks);
        captureCrash(own);
      }
      sweep(false);
    },

    /**
     * En cada latido: la marca de otra pestaña que dejó de latir es de una que
     * murió (cubre que Safari no conserve el id de la pestaña al recargarla).
     */
    sweepStale: (): void => sweep(true),
  };

  function captureCrash(mark: AliveMark) {
    capture(
      {
        kind: "crash",
        context: "page.lifecycle",
        name: "PageCrash",
        message: "La página se cerró de golpe mientras se veía (el navegador la reinició).",
        details: { since: mark.since, lastBeat: mark.at },
      },
      { route: mark.route, viewport: mark.viewport },
    );
  }

  /**
   * `fromBeat`: solo si esta pestaña latió hace poco. Al despertar de una
   * suspensión todas las marcas están viejas; se espera a que las vivas laten.
   */
  function sweep(fromBeat: boolean) {
    const marks = store.readAlive();
    const tab = store.tabId();
    const time = now().getTime();
    const age = (mark: AliveMark) => time - Date.parse(mark.at);
    if (fromBeat && (!marks[tab] || age(marks[tab]) > 2 * BEAT_MS)) return;
    const dead = Object.entries(marks).filter(([id, mark]) => id !== tab && !(age(mark) <= STALE_MS));
    if (dead.length === 0) return;
    for (const [id] of dead) delete marks[id];
    store.writeAlive(marks);
    for (const [, mark] of dead) captureCrash(mark);
  }
}

export type ErrorOutbox = ReturnType<typeof createErrorOutbox>;

/** La del navegador: guarda en localStorage y sube a `/api/diagnostics/errors`. */
export const errorOutbox = createErrorOutbox({
  store: createOutboxStore(browserStorage("localStorage"), browserStorage("sessionStorage"), defaultNewId),
  send: (reports) => diagnosticsApiRepository.send(reports),
  now: () => new Date(),
  newId: defaultNewId,
  device: currentDevice,
});
