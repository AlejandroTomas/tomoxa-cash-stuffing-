import { detectRecurring } from "../domain/subscriptions";
import type { Movement } from "../domain/types";

let n = 0;
const expense = (date: string, concept: string, amount: number, extra: Partial<Movement> = {}): Movement => ({
  id: `m${++n}`,
  kind: "expense",
  date,
  createdAt: `${date}T12:00:00.000Z`,
  amountMinor: amount,
  concept,
  accountId: "visa",
  categoryId: "fun",
  ...extra,
});

describe("detección de suscripciones", () => {
  it("encuentra cobros mensuales de monto fijo", () => {
    const movements = [expense("2026-08-12", "Netflix", 21900), expense("2026-09-12", "NETFLIX", 21900), expense("2026-10-12", "Netflix.com", 21900), expense("2026-10-03", "Súper", 50000)];
    const [netflix, ...rest] = detectRecurring(movements, {}, [], "2026-11-01");
    expect(rest).toEqual([]);
    expect(netflix).toMatchObject({ label: "Netflix.com", frequency: "monthly", amountMinor: 21900, variable: false, count: 3, nextDate: "2026-11-12", looksLikeSubscription: true, accountId: "visa" });
  });

  it("marca monto variable y propone la mediana", () => {
    const movements = [expense("2026-07-15", "CFE", 40000), expense("2026-09-15", "CFE", 52000), expense("2026-11-14", "CFE", 45000)];
    expect(detectRecurring(movements, {}, [], "2026-11-15")[0]).toMatchObject({ frequency: "bimonthly", variable: true, amountMinor: 45000, looksLikeSubscription: false });
  });

  it("ignora irregulares, viejos, cancelados y los que ya están programados", () => {
    const irregular = [expense("2026-09-01", "Taxi", 9000), expense("2026-09-04", "Taxi", 9000), expense("2026-10-20", "Taxi", 9000)];
    const stale = [expense("2026-01-05", "Gimnasio", 50000), expense("2026-02-05", "Gimnasio", 50000)];
    const spotify = [expense("2026-09-20", "Spotify", 11500), expense("2026-10-20", "Spotify", 11500)];
    const cancelled = [expense("2026-09-02", "Disney", 15900), expense("2026-10-02", "Disney", 15900, { id: "gone" })];
    const scheduled = [{ id: "s", label: "Spotify", amountMinor: 11500, variable: false, categoryId: "fun", accountId: "visa", frequency: "monthly" as const, nextDate: "2026-11-20", subscription: true, remindDaysBefore: 2 }];
    expect(detectRecurring([...irregular, ...stale, ...spotify, ...cancelled], { gone: "r" }, scheduled, "2026-11-01")).toEqual([]);
  });
});
