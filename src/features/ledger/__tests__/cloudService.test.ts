import "fake-indexeddb/auto";

import { LedgerDatabase } from "../repositories/ledgerDatabase";
import { createLedgerRepository } from "../repositories/ledger.repository";
import { createLedgerService } from "../services/ledger.service";

let n = 0;
function setup(actor?: string) {
  const db = new LedgerDatabase(`ledger-cloud-${++n}`);
  const repository = createLedgerRepository(() => db);
  let id = 0;
  const service = createLedgerService({ repository, now: () => new Date("2026-11-13T18:00:00.000Z"), newId: () => `new-${++id}`, actor });
  return { repository, service };
}

describe("servicio del libro compartido", () => {
  it("firma cada movimiento con quien lo registra", async () => {
    const { service } = setup("alejandro");
    await service.start("sample");
    const movement = await service.record({ kind: "expense", date: "2026-11-13", concept: "Café", amountMinor: 5000, accountId: "cash", envelopeId: "cash" });
    expect(movement.createdBy).toBe("alejandro");
  });

  it("importa varios movimientos todos o ninguno", async () => {
    const { service } = setup("familia");
    await service.start("sample");
    const ok = await service.recordMany([
      { kind: "expense", date: "2026-11-10", concept: "Oxxo", amountMinor: 4500, accountId: "debit", envelopeId: "week" },
      { kind: "income", date: "2026-11-11", concept: "Reembolso", amountMinor: 20000, accountId: "debit", envelopeId: "available" },
    ]);
    expect(ok.map((movement) => movement.createdBy)).toEqual(["familia", "familia"]);
    const before = (await service.load()).movements.length;
    await expect(
      service.recordMany([
        { kind: "expense", date: "2026-11-12", concept: "Bien", amountMinor: 100, accountId: "debit", envelopeId: "week" },
        { kind: "expense", date: "2026-11-12", concept: "Débito en negativo", amountMinor: 999999999, accountId: "debit", envelopeId: "week" },
      ]),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
    expect((await service.load()).movements).toHaveLength(before);
    await expect(service.recordMany([{ kind: "assignment", date: "2026-11-12", concept: "x", amountMinor: 1, envelopeId: "available", toEnvelopeId: "week" }])).rejects.toMatchObject({
      code: "INVALID_IMPORT",
    });
  });

  it("confirma un pago programado con el monto real y lo pasa a la siguiente fecha", async () => {
    const { service } = setup("alejandro");
    await service.start("sample");
    const { movement, settings } = await service.confirmSchedule("power", { date: "2026-11-15", amountMinor: 51230 });
    expect(movement).toMatchObject({ kind: "expense", concept: "Luz", amountMinor: 51230, scheduleId: "power", envelopeId: "available", accountId: "debit" });
    expect(settings.scheduled.find((schedule) => schedule.id === "power")?.nextDate).toBe("2027-01-15");
    expect((await service.load()).settings?.scheduled.find((schedule) => schedule.id === "power")?.nextDate).toBe("2027-01-15");
  });

  it("omitir avanza la fecha sin registrar nada", async () => {
    const { service } = setup();
    await service.start("sample");
    const before = (await service.load()).movements.length;
    const settings = await service.skipSchedule("streaming");
    expect(settings.scheduled.find((schedule) => schedule.id === "streaming")?.nextDate).toBe("2026-11-12");
    expect((await service.load()).movements).toHaveLength(before);
    await expect(service.skipSchedule("nope")).rejects.toMatchObject({ code: "UNKNOWN_SCHEDULE" });
  });

  it("valida los pagos programados al guardar ajustes y no deja archivar lo que usan", async () => {
    const { service } = setup();
    const { settings } = await service.start("sample");
    const bad = { ...settings!, scheduled: [{ ...settings!.scheduled[0], amountMinor: 0 }] };
    await expect(service.saveSettings(bad)).rejects.toMatchObject({ code: "INVALID_SETTINGS" });
    await service.saveEnvelope({ id: "gym", name: "Gimnasio", description: "", color: "#6fbcc6", icon: "wallet", order: 0, archived: false });
    await service.saveSettings({ ...settings!, scheduled: [...settings!.scheduled, { ...settings!.scheduled[0], id: "gym-fee", label: "Gimnasio", envelopeId: "gym" }] });
    await expect(service.archiveEnvelope("gym")).rejects.toMatchObject({ code: "IN_USE" });
  });

  it("un libro guardado sin pagos programados se lee completo", async () => {
    const { service, repository } = setup();
    await service.start("empty");
    const { scheduled: _scheduled, ...old } = (await service.load()).settings!;
    await repository.saveSettings(old as never);
    expect((await service.load()).settings?.scheduled).toEqual([]);
  });
});
