import { DEFAULT_SETTINGS, SEED_ACCOUNTS, SEED_ENVELOPES } from "../domain/seed";
import { advanceDate, checkSchedule, monthlyCost, occurrencesBetween, scheduleDraft, scheduleReminders, scheduleStatus } from "../domain/schedules";

const [rent, , power, streaming] = DEFAULT_SETTINGS.scheduled;

describe("pagos programados", () => {
  it("avanza según la frecuencia y recorta los meses cortos", () => {
    expect(advanceDate("2026-11-13", "weekly")).toBe("2026-11-20");
    expect(advanceDate("2026-11-13", "biweekly")).toBe("2026-11-27");
    expect(advanceDate("2027-01-31", "monthly")).toBe("2027-02-28");
    expect(advanceDate("2026-11-15", "bimonthly")).toBe("2027-01-15");
    expect(advanceDate("2026-11-15", "yearly")).toBe("2027-11-15");
  });

  it("estado: por confirmar, pronto o después", () => {
    expect(scheduleStatus(streaming, "2026-11-13")).toMatchObject({ state: "due", daysLeft: -32 });
    expect(scheduleStatus(power, "2026-11-13")).toMatchObject({ state: "soon", daysLeft: 2 });
    expect(scheduleStatus({ ...rent, nextDate: "2026-12-02" }, "2026-11-13")).toMatchObject({ state: "later" });
  });

  it("costo mensual y fechas dentro de un rango", () => {
    expect(monthlyCost({ amountMinor: 120000, frequency: "yearly" })).toBe(10000);
    expect(monthlyCost({ amountMinor: 10000, frequency: "weekly" })).toBe(43333);
    expect(occurrencesBetween({ ...streaming, nextDate: "2026-11-12" }, "2026-11-01", "2027-01-31")).toEqual(["2026-11-12", "2026-12-12", "2027-01-12"]);
  });

  it("el gasto que registra lleva su origen", () => {
    expect(scheduleDraft(rent, { date: "2026-11-02", amountMinor: 650000 })).toEqual({
      kind: "expense",
      date: "2026-11-02",
      concept: "Renta",
      amountMinor: 650000,
      accountId: "debit",
      envelopeId: "available",
      scheduleId: "rent",
    });
  });

  it("valida contra cuentas y sobres activos", () => {
    expect(checkSchedule(rent, SEED_ACCOUNTS, SEED_ENVELOPES)).toBeNull();
    expect(checkSchedule({ ...rent, label: " " }, SEED_ACCOUNTS, SEED_ENVELOPES)?.field).toBe("label");
    expect(checkSchedule({ ...rent, accountId: "nope" }, SEED_ACCOUNTS, SEED_ENVELOPES)?.field).toBe("accountId");
    expect(checkSchedule({ ...rent, envelopeId: "savings" }, SEED_ACCOUNTS, SEED_ENVELOPES.map((e) => ({ ...e, archived: e.id === "savings" })))?.field).toBe("envelopeId");
    expect(checkSchedule({ ...rent, remindDaysBefore: 99 }, SEED_ACCOUNTS, SEED_ENVELOPES)?.field).toBe("remindDaysBefore");
  });

  it("avisa de los que tocan y los que están cerca", () => {
    const reminders = scheduleReminders(DEFAULT_SETTINGS.scheduled, "2026-11-13");
    expect(reminders.map((reminder) => reminder.title)).toEqual(["Por confirmar: Suscripción de streaming", "Por confirmar: Internet", "Por confirmar: Renta", "Luz el 15 nov"]);
  });
});
