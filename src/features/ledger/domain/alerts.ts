import { paymentDueSoon, type CardSummary } from "./cards";
import { formatMinor } from "./money";
import type { ScheduleStatus } from "./schedules";
import type { Envelope } from "./types";

/** Algo que atender, con a dónde ir a resolverlo. */
export interface LedgerAlert {
  id: string;
  tone: "danger" | "warning" | "info";
  title: string;
  detail: string;
  href: string;
}

interface AlertInput {
  cards: readonly CardSummary[];
  unbackedDebt: number;
  overdrawn: readonly { envelope: Envelope; balance: number }[];
  schedules: readonly ScheduleStatus[];
}

const dayFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
const day = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return dayFormat.format(new Date(y, m - 1, d)).replace(/\./g, "");
};

/** Todo lo pendiente, de lo más urgente a lo menos: pagos de tarjeta, sobregiros, deuda sin respaldo, mensualidades y pagos programados. */
export function ledgerAlerts({ cards, unbackedDebt, overdrawn, schedules }: AlertInput): LedgerAlert[] {
  const alerts: LedgerAlert[] = [];
  for (const card of cards) {
    const { statement } = card;
    if (paymentDueSoon(statement)) {
      alerts.push({
        id: `pay:${card.account.id}`,
        tone: statement.daysLeft < 0 ? "danger" : "warning",
        title: `Paga ${formatMinor(statement.amount)} de ${card.account.name}`,
        detail: statement.daysLeft < 0 ? `Venció el ${day(statement.due)}` : statement.daysLeft === 0 ? "Vence hoy" : `Antes del ${day(statement.due)} para no generar intereses`,
        href: "/cuentas",
      });
    }
  }
  for (const { envelope, balance } of overdrawn) {
    alerts.push({ id: `over:${envelope.id}`, tone: "danger", title: `${envelope.name} está sobregirado`, detail: `Le faltan ${formatMinor(-balance)}: cúbrelo con otro sobre`, href: "/cuentas" });
  }
  if (unbackedDebt > 0) {
    alerts.push({ id: "unbacked", tone: "danger", title: "Deuda sin dinero apartado", detail: `${formatMinor(unbackedDebt)} de tus tarjetas no tienen respaldo`, href: "/cuentas" });
  }
  for (const card of cards) {
    for (const plan of card.plans) {
      if (!plan.nextDue || !plan.next) continue;
      alerts.push({
        id: `msi:${plan.purchase.id}`,
        tone: "warning",
        title: `Aparta la mensualidad ${plan.next.number} de ${plan.months}`,
        detail: `${plan.purchase.concept}: ${formatMinor(plan.next.amountMinor)} (${card.account.name})`,
        href: "/cuentas",
      });
    }
  }
  for (const { schedule, state, daysLeft } of schedules) {
    if (state === "later") continue;
    alerts.push({
      id: `schedule:${schedule.id}`,
      tone: state === "due" ? "warning" : "info",
      title: state === "due" ? `Por confirmar: ${schedule.label}` : `${schedule.label} ${daysLeft === 1 ? "mañana" : `el ${day(schedule.nextDate)}`}`,
      detail: `${schedule.variable ? "Aprox. " : ""}${formatMinor(schedule.amountMinor)}${schedule.subscription ? " · suscripción" : ""}`,
      href: "/programados",
    });
  }
  return alerts;
}
