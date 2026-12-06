import { computeBalances, stashTotal } from "../domain/balances";
import type { LegacyContents } from "../domain/legacy";
import { createMemoryLedgerRepository } from "../repositories/ledger.repository";
import { createLedgerService } from "../services/ledger.service";

function setup(actor = "alejandro", legacy?: LegacyContents) {
  const repository = createMemoryLedgerRepository(legacy);
  let id = 0;
  const service = createLedgerService({ repository, now: () => new Date("2026-12-06T18:00:00.000Z"), newId: () => `new-${++id}`, actor });
  return { repository, service };
}

describe("servicio del libro", () => {
  it("sin empezar no abre ni registra", async () => {
    const { service } = setup();
    expect(await service.open()).toBeNull();
    await expect(service.record({ kind: "income", date: "2026-12-06", concept: "x", amountMinor: 100, accountId: "cash" })).rejects.toMatchObject({ code: "NOT_STARTED" });
  });

  it("registra con quien lo hizo y valida contra lo guardado", async () => {
    const { service } = setup("edith");
    await service.start("sample");
    const movement = await service.record({ kind: "expense", date: "2026-12-06", concept: " Café ", amountMinor: 50_00, accountId: "cash", categoryId: "cat-comida" });
    expect(movement).toMatchObject({ createdBy: "edith", concept: "Café", createdAt: "2026-12-06T18:00:00.000Z" });
    await expect(service.record({ kind: "expense", date: "2026-12-06", concept: "Mucho", amountMinor: 999_999_00, accountId: "cash", categoryId: "cat-comida" })).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
  });

  it("pago dividido: todo o nada, y se cancela completo", async () => {
    const { service } = setup();
    await service.start("sample");
    const parts = await service.recordSplit([
      { kind: "expense", date: "2026-12-06", concept: "Súper", amountMinor: 100_00, accountId: "cash", categoryId: "cat-despensa" },
      { kind: "expense", date: "2026-12-06", concept: "Súper", amountMinor: 200_00, accountId: "visa", categoryId: "cat-despensa" },
    ]);
    expect(new Set(parts.map((part) => part.splitId)).size).toBe(1);
    const reversals = await service.cancel(parts[0].id, "2026-12-06");
    expect(reversals.map((reversal) => reversal.reversalOf).sort()).toEqual(parts.map((part) => part.id).sort());
    await expect(service.cancel(parts[1].id, "2026-12-06")).rejects.toMatchObject({ code: "ALREADY_REVERSED" });
    await expect(
      service.recordSplit([
        { kind: "expense", date: "2026-12-06", concept: "A", amountMinor: 1, accountId: "cash", categoryId: "cat-despensa" },
        { kind: "expense", date: "2026-12-06", concept: "B", amountMinor: 1, accountId: "visa", categoryId: "cat-despensa" },
      ]),
    ).rejects.toMatchObject({ code: "INVALID_SPLIT" });
  });

  it("importa todos o ninguno, solo gastos e ingresos", async () => {
    const { service } = setup();
    await service.start("sample");
    const before = (await service.load()).movements.length;
    await expect(
      service.recordMany([
        { kind: "expense", date: "2026-12-06", concept: "Bien", amountMinor: 100, accountId: "debit", categoryId: "cat-otros" },
        { kind: "expense", date: "2026-12-06", concept: "Mal", amountMinor: 999_999_999, accountId: "debit", categoryId: "cat-otros" },
      ]),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
    expect((await service.load()).movements).toHaveLength(before);
    await expect(service.recordMany([{ kind: "transfer", date: "2026-12-06", concept: "x", amountMinor: 1, accountId: "debit", toAccountId: "cash" }])).rejects.toMatchObject({ code: "INVALID_IMPORT" });
  });

  it("categorías: nombre único, archivar salvo que un programado la use", async () => {
    const { service } = setup();
    await service.start("sample");
    const created = await service.saveCategory({ id: "c1", name: " Gym ", color: "#635bff", icon: "health", order: 0, archived: false, budget: { amountMinor: 500_00, period: "month" } });
    expect(created).toMatchObject({ name: "Gym", order: 7, archived: false });
    await expect(service.saveCategory({ ...created, id: "c2" })).rejects.toMatchObject({ code: "NAME_TAKEN" });
    expect(await service.setCategoryArchived("c1", true)).toMatchObject({ archived: true });
    await expect(service.setCategoryArchived("cat-casa", true)).rejects.toMatchObject({ code: "IN_USE" });
  });

  it("apartados: se archivan solo vacíos", async () => {
    const { service } = setup();
    await service.start("sample");
    await expect(service.archiveStash("stash-ahorro")).rejects.toMatchObject({ code: "NOT_EMPTY" });
    const stash = await service.saveStash({ id: "s1", name: "Viaje", color: "#0a96b4", order: 0, archived: false, goalMinor: 10000_00 });
    await service.record({ kind: "setAside", date: "2026-12-06", concept: "Apartar", amountMinor: 100_00, accountId: "cash", stashId: stash.id });
    const data = await service.load();
    expect(stashTotal(computeBalances(data), "s1")).toBe(100_00);
    await service.record({ kind: "release", date: "2026-12-06", concept: "Sacar", amountMinor: 100_00, accountId: "cash", stashId: stash.id });
    expect(await service.archiveStash("s1")).toMatchObject({ archived: true });
  });

  it("cuentas: la tarjeta se paga con un débito; un débito que paga una tarjeta no se archiva", async () => {
    const { service } = setup();
    await service.start("sample");
    await expect(service.saveAccount({ name: "Nu", kind: "credit", cutoffDay: 10, paymentDays: 20, payFromAccountId: "cash" })).rejects.toMatchObject({ code: "INVALID_SETTINGS" });
    const nu = await service.saveAccount({ name: "Nu", kind: "credit", cutoffDay: 10, paymentDays: 20, payFromAccountId: "debit" });
    expect(nu.card).toEqual({ cutoffDay: 10, paymentDays: 20, payFromAccountId: "debit" });
    const bbva = await service.saveAccount({ name: "BBVA", kind: "debit" });
    // La usa un pago programado (y además tiene dinero).
    await expect(service.archiveAccount("debit")).rejects.toMatchObject({ code: "IN_USE" });
    await service.saveAccount({ id: nu.id, name: "Nu", kind: "credit", cutoffDay: 10, paymentDays: 20, payFromAccountId: bbva.id });
    await expect(service.archiveAccount(bbva.id)).rejects.toMatchObject({ code: "IN_USE" });
    expect(await service.archiveAccount(nu.id)).toMatchObject({ archived: true });
  });

  it("confirma y omite pagos programados", async () => {
    const { service } = setup();
    await service.start("sample");
    const { movement, settings } = await service.confirmSchedule("streaming", { date: "2026-12-14", amountMinor: 219_00 });
    expect(movement).toMatchObject({ kind: "expense", categoryId: "cat-salidas", accountId: "visa", scheduleId: "streaming" });
    expect(settings.scheduled.find((schedule) => schedule.id === "streaming")?.nextDate).toBe("2027-01-14");
    expect((await service.skipSchedule("rent")).scheduled.find((schedule) => schedule.id === "rent")?.nextDate).toBe("2027-01-22");
  });

  it("ajustes: valida y quita el aviso de migración al cerrarlo", async () => {
    const { service } = setup();
    await service.start("empty");
    const data = await service.load();
    const saved = await service.saveSettings({ ...data.settings!, weekStartsOn: 1, migrationNotice: undefined });
    expect(saved.weekStartsOn).toBe(1);
    expect("migrationNotice" in saved).toBe(false);
    await expect(service.saveSettings({ ...saved, recurringIncome: [{ id: "x", label: "Nómina", weekday: 9, accountId: "debit" }] })).rejects.toMatchObject({ code: "INVALID_SETTINGS" });
  });

  it("un libro de sobres se migra al abrirlo, una vez, y la copia vieja se conserva", async () => {
    const legacy: LegacyContents = {
      accounts: [{ id: "debit", name: "Débito", kind: "debit", archived: false }],
      envelopes: [
        { id: "available", name: "Disponible", description: "", color: "#2f6bff", icon: "wallet", order: 0, archived: false },
        { id: "food", name: "Comida", description: "", color: "#f2591d", icon: "wallet", order: 1, archived: false },
      ],
      movements: [
        { id: "a", kind: "income", date: "2026-11-01", createdAt: "2026-11-01T10:00:00.000Z", amountMinor: 1000_00, concept: "Nómina", accountId: "debit", envelopeId: "available" },
        { id: "b", kind: "assignment", date: "2026-11-01", createdAt: "2026-11-01T10:01:00.000Z", amountMinor: 300_00, concept: "Reparto", envelopeId: "available", toEnvelopeId: "food" },
        { id: "c", kind: "expense", date: "2026-11-02", createdAt: "2026-11-02T10:00:00.000Z", amountMinor: 100_00, concept: "Tacos", accountId: "debit", envelopeId: "food" },
      ],
      settings: { recurringIncome: [], scheduled: [], weekStartsOn: 1, currency: "MXN" },
    };
    const { service, repository } = setup("alejandro", legacy);
    const opened = await service.open();
    expect(opened?.movements.map((movement) => movement.id)).toEqual(["a", "c"]);
    expect(opened?.settings?.migrationNotice?.envelopes).toEqual([{ name: "Comida", amountMinor: 200_00 }]);
    expect(repository.archivedLegacy?.movements).toHaveLength(3);
    expect(await repository.status()).toBe("current");
    expect((await service.open())?.movements).toHaveLength(2);
  });
});
