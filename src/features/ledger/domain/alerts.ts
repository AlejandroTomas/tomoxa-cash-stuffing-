import type { AccountPosition } from "./balances";
import type { BudgetStatus } from "./budget";
import { paymentDueSoon, type CardSummary } from "./cards";
import { formatMinor } from "./money";
import type { ScheduleStatus } from "./schedules";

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
  positions: readonly AccountPosition[];
  budgets: readonly BudgetStatus[];
  schedules: readonly ScheduleStatus[];
}

const dayFormat = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
const day = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return dayFormat.format(new Date(y, m - 1, d)).replace(/\./g, "");
};

/**
 * Todo lo pendiente, de lo más urgente a lo menos: pagos de tarjeta, débito que
 * no cubre lo que debes, topes rebasados y pagos programados.
 */
export function ledgerAlerts({ cards, positions, budgets, schedules }: AlertInput): LedgerAlert[] {
  const alerts: LedgerAlert[] = [];
  for (const card of cards) {
    const { statement } = card;
    if (paymentDueSoon(statement)) {
      alerts.push({
        id: `pay:${card.account.id}`,
        tone: statement.daysLeft < 0 ? "danger" : "warning",
        title: `Paga ${formatMinor(statement.amount)} de ${card.account.name}`,
        detail: statement.daysLeft < 0 ? `Venció el ${day(statement.due)}` : statement.daysLeft === 0 ? "Vence hoy" : `Antes del ${day(statement.due)} para no generar intereses`,
        href: "/dinero",
      });
    }
  }
  for (const position of positions) {
    if (position.freeMinor >= 0) continue;
    const short = formatMinor(-position.freeMinor);
    alerts.push({
      id: `short:${position.account.id}`,
      tone: "danger",
      title: position.forCardsMinor > 0 ? `${position.account.name} no cubre tus tarjetas` : `${position.account.name} no alcanza para tus apartados`,
      detail: position.forCardsMinor > 0 ? `Te faltan ${short} para pagar lo que debes` : `Te faltan ${short}: saca algo de un apartado`,
      href: "/dinero",
    });
  }
  for (const status of budgets) {
    if (status.remainingMinor >= 0) continue;
    alerts.push({
      id: `over:${status.category.id}`,
      tone: "warning",
      title: `Te pasaste en ${status.category.name}`,
      detail: `${formatMinor(-status.remainingMinor)} arriba de tu tope de ${formatMinor(status.budget.amountMinor)}`,
      href: "/categorias",
    });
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
