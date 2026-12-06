import { DEFAULT_SETTINGS, SEED_ACCOUNTS, SEED_CATEGORIES } from "../domain/seed";
import { advanceDate, checkSchedule, monthlyCost, occurrencesBetween, scheduleDraft, scheduleReminders, scheduleStatus } from "../domain/schedules";

const [rent, power, streaming] = DEFAULT_SETTINGS.scheduled;

describe("pagos programados", () => {
  it("avanza según la frecuencia y recorta los meses cortos", () => {
    expect(advanceDate("2026-11-13", "weekly")).toBe("2026-11-20");
    expect(advanceDate("2026-11-13", "biweekly")).toBe("2026-11-27");
    expect(advanceDate("2027-01-31", "monthly")).toBe("2027-02-28");
    expect(advanceDate("2026-11-15", "bimonthly")).toBe("2027-01-15");
    expect(advanceDate("2026-11-15", "yearly")).toBe("2027-11-15");
  });

  it("estado: por confirmar, pronto o después", () => {
    expect(scheduleStatus(streaming, "2026-12-20")).toMatchObject({ state: "due", daysLeft: -6 });
    expect(scheduleStatus(streaming, "2026-12-13")).toMatchObject({ state: "soon", daysLeft: 1 });
    expect(scheduleStatus(power, "2026-12-06")).toMatchObject({ state: "later" });
  });

  it("costo mensual y fechas dentro de un rango", () => {
    expect(monthlyCost({ amountMinor: 120000, frequency: "yearly" })).toBe(10000);
    expect(monthlyCost({ amountMinor: 10000, frequency: "weekly" })).toBe(43333);
    expect(occurrencesBetween(streaming, "2026-12-01", "2027-02-28")).toEqual(["2026-12-14", "2027-01-14", "2027-02-14"]);
  });

  it("el gasto que registra lleva su categoría y su origen", () => {
    expect(scheduleDraft(rent, { date: "2026-12-22", amountMinor: 450000 })).toEqual({
      kind: "expense",
      date: "2026-12-22",
      concept: "Renta",
      amountMinor: 450000,
      accountId: "debit",
      categoryId: "cat-casa",
      scheduleId: "rent",
    });
  });

  it("valida contra cuentas y categorías activas", () => {
    expect(checkSchedule(rent, SEED_ACCOUNTS, SEED_CATEGORIES)).toBeNull();
    expect(checkSchedule({ ...rent, label: " " }, SEED_ACCOUNTS, SEED_CATEGORIES)?.field).toBe("label");
    expect(checkSchedule({ ...rent, accountId: "nope" }, SEED_ACCOUNTS, SEED_CATEGORIES)?.field).toBe("accountId");
    expect(checkSchedule(rent, SEED_ACCOUNTS, SEED_CATEGORIES.map((c) => ({ ...c, archived: c.id === "cat-casa" })))?.field).toBe("categoryId");
    expect(checkSchedule({ ...rent, remindDaysBefore: 99 }, SEED_ACCOUNTS, SEED_CATEGORIES)?.field).toBe("remindDaysBefore");
  });

  it("avisa de los que tocan y los que están cerca", () => {
    const reminders = scheduleReminders(DEFAULT_SETTINGS.scheduled, "2026-12-20");
    expect(reminders.map((reminder) => reminder.title)).toEqual(["Por confirmar: Streaming", "Renta el 22 dic"]);
  });
});
