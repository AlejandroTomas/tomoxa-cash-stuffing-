import { NetworkError, ServerError, ValidationError } from "@/core/errors";
import { newId } from "@/utils/newId";
import { clientErrorBatchSchema, deviceLabel, shouldCapture, type ClientError, type StoredClientError } from "../domain/clientError";
import { createOutboxStore, type KeyValueStorage } from "../repositories/errorOutbox.local";
import type { DiagnosticsRepository } from "../repositories/diagnostics.mongo";
import { createDiagnosticsServer, RETENTION_DAYS } from "../services/diagnostics.server";
import { BEAT_MS, createErrorOutbox, DEDUPE_MS, MAX_PENDING, STALE_MS } from "../services/errorOutbox.service";

const memoryStorage = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
};

function setup({ send = jest.fn<Promise<unknown>, [readonly ClientError[]]>().mockResolvedValue({}) } = {}) {
  let clock = Date.parse("2026-11-14T12:00:00.000Z");
  let ids = 0;
  let route = "/sobres";
  const storage = memoryStorage();
  let tab = "tab-a";
  const session = { getItem: () => tab, setItem: () => undefined, removeItem: () => undefined };
  const store = createOutboxStore(storage, session, () => "unused");
  const outbox = createErrorOutbox({
    store,
    send,
    now: () => new Date(clock),
    newId: () => `report-${String(++ids).padStart(4, "0")}`,
    device: () => ({ route, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Version/18.1 Mobile/15E148 Safari/604.1", viewport: "390×664 @3", online: true }),
  });
  return {
    outbox,
    store,
    send,
    advance: (ms: number) => (clock += ms),
    goTo: (path: string) => (route = path),
    /** Otra pestaña del mismo navegador (comparte localStorage). */
    switchTab: (id: string) => (tab = id),
  };
}

const boom = { kind: "error" as const, context: "ledger/load", name: "TypeError", message: "undefined is not an object" };

describe("qué errores se guardan", () => {
  it("guarda los bugs y las fallas del servidor, no los casos ya explicados al usuario", () => {
    expect(shouldCapture({ error: new TypeError("x"), message: "x" })).toBe(true);
    expect(shouldCapture({ error: new ServerError(), message: "" })).toBe(true);
    expect(shouldCapture({ error: new ValidationError(), message: "" })).toBe(false);
    expect(shouldCapture({ error: new NetworkError(), message: "" })).toBe(false);
    expect(shouldCapture({ error: new Error("ResizeObserver loop completed with undelivered notifications."), message: "ResizeObserver loop completed with undelivered notifications." })).toBe(false);
  });

  it("nombra el dispositivo y el navegador", () => {
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1")).toBe("iPhone · Safari 18.1");
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1")).toBe("iPhone · Chrome 131");
    expect(deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe("Mac · Chrome 131");
  });
});

describe("outbox de errores", () => {
  it("guarda con los datos del dispositivo y los repetidos se cuentan en uno", () => {
    const { outbox, store, advance } = setup();
    outbox.capture(boom);
    advance(60_000);
    outbox.capture(boom);
    const [report, ...rest] = store.read();
    expect(rest).toHaveLength(0);
    expect(report).toMatchObject({ route: "/sobres", viewport: "390×664 @3", count: 2, firstAt: "2026-11-14T12:00:00.000Z", lastAt: "2026-11-14T12:01:00.000Z" });
    expect(clientErrorBatchSchema.safeParse({ reports: [report] }).success).toBe(true);
  });

  it("pasada la ventana, o en otra pantalla, es otro reporte", () => {
    const { outbox, store, advance, goTo } = setup();
    outbox.capture(boom);
    advance(DEDUPE_MS + 1);
    outbox.capture(boom);
    goTo("/");
    outbox.capture(boom);
    expect(store.read()).toHaveLength(3);
  });

  it("se queda con los más nuevos si se juntan demasiados", () => {
    const { outbox, store } = setup();
    for (let index = 0; index < MAX_PENDING + 5; index++) outbox.capture({ ...boom, message: `error ${index}` });
    const pending = store.read();
    expect(pending).toHaveLength(MAX_PENDING);
    expect(pending.at(-1)?.message).toBe(`error ${MAX_PENDING + 4}`);
  });

  it("corta los textos largos para no pasar los límites", () => {
    const { outbox, store } = setup();
    outbox.capture({ ...boom, message: "x".repeat(5000), stack: "s".repeat(50_000), details: { big: "d".repeat(10_000) } });
    expect(clientErrorBatchSchema.safeParse({ reports: store.read() }).success).toBe(true);
  });

  it("sube lo pendiente y lo borra del dispositivo", async () => {
    const { outbox, store, send } = setup();
    outbox.capture(boom);
    outbox.capture({ ...boom, message: "otro" });
    await expect(outbox.flush()).resolves.toBe(2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(store.read()).toHaveLength(0);
  });

  it("sin red o sin sesión se queda guardado para la siguiente, sin lanzar", async () => {
    const send = jest.fn<Promise<unknown>, [readonly ClientError[]]>().mockRejectedValue(new NetworkError());
    const { outbox, store } = setup({ send });
    outbox.capture(boom);
    await expect(outbox.flush()).resolves.toBe(0);
    expect(store.read()).toHaveLength(1);
  });

  it("dos subidas a la vez son una sola", async () => {
    const { outbox, send } = setup();
    outbox.capture(boom);
    await Promise.all([outbox.flush(), outbox.flush()]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("lo que se repite mientras sube se vuelve a subir con su nueva cuenta", async () => {
    let release: () => void = () => undefined;
    const send = jest.fn<Promise<unknown>, [readonly ClientError[]]>().mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve({})))).mockResolvedValue({});
    const { outbox, store, advance } = setup({ send });
    outbox.capture(boom);
    const flushing = outbox.flush();
    advance(1000);
    outbox.capture(boom);
    release();
    await flushing;
    expect(store.read()).toEqual([expect.objectContaining({ count: 2 })]);
    await outbox.flush();
    expect(send).toHaveBeenLastCalledWith([expect.objectContaining({ count: 2 })]);
    expect(store.read()).toHaveLength(0);
  });

  it("si la visita anterior murió mientras se veía, registra un cierre con su pantalla", () => {
    const { outbox, store, goTo } = setup();
    outbox.markAlive();
    goTo("/");
    // … Safari mata la pestaña y la vuelve a abrir:
    outbox.checkPreviousCrash();
    expect(store.read()).toEqual([expect.objectContaining({ kind: "crash", route: "/sobres", viewport: "390×664 @3" })]);
    expect(store.readAlive()).toEqual({});
  });

  it("otra pestaña abierta y viéndose no es un cierre", () => {
    const { outbox, store, switchTab, advance } = setup();
    outbox.markAlive();
    switchTab("tab-b");
    advance(BEAT_MS);
    outbox.checkPreviousCrash();
    outbox.markAlive();
    expect(store.read()).toHaveLength(0);
    expect(Object.keys(store.readAlive())).toEqual(["tab-a", "tab-b"]);
  });

  it("la marca de otra pestaña que dejó de latir es un cierre (aunque Safari no guarde el id)", () => {
    const { outbox, store, switchTab, advance } = setup();
    outbox.markAlive();
    switchTab("tab-b");
    outbox.checkPreviousCrash();
    outbox.markAlive();
    for (let elapsed = 0; elapsed <= STALE_MS; elapsed += BEAT_MS) {
      advance(BEAT_MS);
      outbox.sweepStale();
      outbox.markAlive();
    }
    expect(store.read()).toEqual([expect.objectContaining({ kind: "crash" })]);
    expect(Object.keys(store.readAlive())).toEqual(["tab-b"]);
  });

  it("al despertar de una suspensión no culpa a las demás pestañas", () => {
    const { outbox, store, switchTab, advance } = setup();
    outbox.markAlive();
    switchTab("tab-b");
    outbox.markAlive();
    advance(60 * 60_000);
    outbox.sweepStale();
    expect(store.read()).toHaveLength(0);
  });

  it("ocultarse o cerrarse normal no es un cierre", () => {
    const { outbox, store } = setup();
    outbox.markAlive();
    outbox.markClean();
    outbox.checkPreviousCrash();
    expect(store.read()).toHaveLength(0);
  });
});

describe("errores en el servidor", () => {
  it("firma con el usuario, pone vencimiento y no acepta fechas del futuro", async () => {
    const save = jest.fn<Promise<number>, [readonly (StoredClientError & { expiresAt: Date })[]]>().mockResolvedValue(1);
    const repository = { save, list: jest.fn(), clear: jest.fn() } as unknown as DiagnosticsRepository;
    const now = new Date("2026-11-14T12:00:00.000Z");
    const server = createDiagnosticsServer({ repository, now: () => now });
    const { outbox, store } = setup();
    outbox.capture(boom);
    const [report] = store.read();
    await server.save("edith", [{ ...report, lastAt: "2027-01-01T00:00:00.000Z" }]);
    const [saved] = save.mock.calls[0][0];
    expect(saved).toMatchObject({ username: "edith", receivedAt: now.toISOString(), lastAt: now.toISOString() });
    expect(saved.expiresAt.getTime() - now.getTime()).toBe(RETENTION_DAYS * 86_400_000);
  });
});

describe("ids sin contexto seguro", () => {
  it("genera un UUID v4 aunque falte crypto.randomUUID (teléfono por http en la red local)", () => {
    const original = globalThis.crypto.randomUUID;
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      const ids = new Set(Array.from({ length: 50 }, () => newId()));
      expect(ids.size).toBe(50);
      for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      Object.defineProperty(globalThis.crypto, "randomUUID", { value: original, configurable: true });
    }
  });
});
