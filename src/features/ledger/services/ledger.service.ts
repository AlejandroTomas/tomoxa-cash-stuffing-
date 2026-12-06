import { checkAccount, checkArchiveAccount, type AccountInput } from "../domain/accounts";
import { createBackup, parseBackup, type LedgerBackup } from "../domain/backup";
import { computeBalances, stashTotal } from "../domain/balances";
import { checkSettings } from "../domain/cards";
import { checkArchiveCategory, checkArchiveStash, checkCategory, checkStash } from "../domain/categories";
import { migrateLegacy, type LegacyContents } from "../domain/legacy";
import { checkCounts, reconcileDrafts, type ReconcileInput } from "../domain/reconcile";
import { advanceDate, scheduleDraft } from "../domain/schedules";
import { normalizeSettings, startingData, type StartMode } from "../domain/seed";
import type { Account, Category, LedgerSettings, Movement, Stash } from "../domain/types";
import { checkMovement, type MovementDraft } from "../domain/validation";
import { LedgerRuleError } from "../errors/ledger-errors";
import type { LedgerData, LedgerRepository } from "../repositories/ledger.repository";

interface ServiceDeps {
  repository: LedgerRepository;
  now: () => Date;
  newId: () => string;
  /** Quién registra (libro compartido). Se guarda en cada movimiento nuevo. */
  actor?: string;
}

/** Tope de movimientos por importación de estado de cuenta. */
export const IMPORT_MAX = 500;

/** Un problema de reglas, listo para lanzar. */
const rule = (issue: { code: string; field: string; message: string }) => new LedgerRuleError(issue);

/**
 * services/: las reglas del libro. Siempre valida contra lo guardado (no contra
 * lo que crea la pantalla), registra y devuelve lo nuevo. No sabe de React.
 */
export function createLedgerService({ repository, now, newId, actor }: ServiceDeps) {
  /** Valida en orden (cada uno ya con los anteriores aplicados) y guarda todos juntos. */
  async function addValidated(drafts: readonly MovementDraft[]): Promise<Movement[]> {
    const data = await repository.loadAll();
    const at = now().toISOString();
    const added: Movement[] = [];
    for (const draft of drafts) {
      const complete: MovementDraft = { ...draft, concept: draft.concept.trim() };
      const issue = checkMovement(complete, { ...data, movements: [...data.movements, ...added] });
      if (issue) throw rule(issue);
      added.push({ ...complete, id: newId(), createdAt: at, ...(actor ? { createdBy: actor } : {}) });
    }
    await repository.addMovements(added);
    return added;
  }

  /** Escribir en un libro que nadie ha empezado dejaría datos sueltos. */
  async function requireStarted(): Promise<LedgerData> {
    if ((await repository.status()) !== "current") throw rule({ code: "NOT_STARTED", field: "form", message: "Primero elige cómo empezar tu libro." });
    return repository.loadAll();
  }

  async function load(): Promise<LedgerData> {
    const data = await repository.loadAll();
    return { ...data, settings: normalizeSettings(data.settings) };
  }

  /** El libro de sobres pasa a cuentas y categorías (la copia vieja la guarda el repositorio). */
  async function migrate(legacy: LegacyContents): Promise<LedgerData> {
    const at = now().toISOString();
    await repository.replaceAll(migrateLegacy(legacy, at), at);
    return load();
  }

  const nextOrder = (items: readonly { order: number }[]) => Math.max(-1, ...items.map((item) => item.order)) + 1;

  return {
    /** Abre el libro guardado; `null` si nunca se empezó. Un libro de sobres se migra aquí, una vez. */
    async open(): Promise<LedgerData | null> {
      const status = await repository.status();
      if (status === "none") return null;
      if (status === "legacy") return migrate(await repository.loadLegacy());
      return load();
    },

    load,

    /** Empieza (o vuelve a empezar) de cero o con los datos de ejemplo. Reemplaza lo que hubiera. */
    async start(mode: StartMode): Promise<LedgerData> {
      await repository.replaceAll(startingData(mode), now().toISOString());
      return load();
    },

    /** Todo el libro como respaldo (para descargar). */
    async exportBackup(): Promise<LedgerBackup> {
      const data = await requireStarted();
      return createBackup({ accounts: data.accounts, categories: data.categories, stashes: data.stashes, movements: data.movements, settings: normalizeSettings(data.settings) }, now().toISOString());
    },

    /** Reemplaza el libro con un respaldo (de esta versión o de la de sobres), solo si es válido completo. */
    async importBackup(text: string): Promise<LedgerData> {
      const at = now().toISOString();
      const result = parseBackup(text, at);
      if ("message" in result) throw rule({ code: "INVALID_BACKUP", field: "form", message: result.message });
      await repository.replaceAll(result.contents, at);
      return load();
    },

    /** Registra un movimiento si cumple las reglas. */
    async record(draft: MovementDraft): Promise<Movement> {
      await requireStarted();
      const [movement] = await addValidated([draft]);
      return movement;
    },

    /**
     * Un gasto pagado con varias formas (efectivo + tarjeta…): una parte por
     * cuenta, misma categoría, fecha y concepto. Se guardan todas o ninguna y se
     * cancelan juntas.
     */
    async recordSplit(parts: MovementDraft[]): Promise<Movement[]> {
      await requireStarted();
      if (parts.length < 2 || parts.some((part) => part.kind !== "expense" || part.installments !== undefined)) {
        throw rule({ code: "INVALID_SPLIT", field: "form", message: "Un pago dividido son dos o más formas de pago de un mismo gasto, sin meses." });
      }
      const [first] = parts;
      if (parts.some((part) => part.categoryId !== first.categoryId || part.date !== first.date || part.concept.trim() !== first.concept.trim())) {
        throw rule({ code: "INVALID_SPLIT", field: "form", message: "Las partes de un pago dividido comparten categoría, fecha y concepto." });
      }
      if (new Set(parts.map((part) => part.accountId)).size !== parts.length) {
        throw rule({ code: "INVALID_SPLIT", field: "form", message: "Usa cada cuenta una sola vez en el pago dividido." });
      }
      const splitId = newId();
      return addValidated(parts.map((part) => ({ ...part, splitId })));
    },

    /** Renglones de un estado de cuenta: se validan en orden y se guardan todos o ninguno. */
    async recordMany(drafts: MovementDraft[]): Promise<Movement[]> {
      await requireStarted();
      if (!drafts.length) throw rule({ code: "EMPTY_IMPORT", field: "form", message: "Elige al menos un movimiento." });
      if (drafts.length > IMPORT_MAX) throw rule({ code: "IMPORT_TOO_LARGE", field: "form", message: `Importa como máximo ${IMPORT_MAX} movimientos a la vez.` });
      if (drafts.some((draft) => draft.kind !== "expense" && draft.kind !== "income")) {
        throw rule({ code: "INVALID_IMPORT", field: "form", message: "Solo se importan gastos e ingresos." });
      }
      return addValidated(drafts.map(({ splitId: _splitId, installments: _installments, scheduleId: _scheduleId, stashId: _stashId, ...draft }) => draft));
    },

    /** Registra el pago programado que tocaba (con el monto y fecha reales) y lo pasa a su siguiente fecha. */
    async confirmSchedule(scheduleId: string, { date, amountMinor }: { date: string; amountMinor: number }): Promise<{ movement: Movement; settings: LedgerSettings }> {
      const settings = normalizeSettings((await requireStarted()).settings);
      const schedule = settings.scheduled.find((candidate) => candidate.id === scheduleId);
      if (!schedule) throw rule({ code: "UNKNOWN_SCHEDULE", field: "form", message: "Ese pago programado ya no existe." });
      const [movement] = await addValidated([scheduleDraft(schedule, { date, amountMinor })]);
      const next = { ...settings, scheduled: settings.scheduled.map((candidate) => (candidate.id === scheduleId ? { ...candidate, nextDate: advanceDate(candidate.nextDate, candidate.frequency) } : candidate)) };
      await repository.saveSettings(next);
      return { movement, settings: next };
    },

    /** Omite esta vez un pago programado: pasa a su siguiente fecha. */
    async skipSchedule(scheduleId: string): Promise<LedgerSettings> {
      const settings = normalizeSettings((await requireStarted()).settings);
      if (!settings.scheduled.some((candidate) => candidate.id === scheduleId)) throw rule({ code: "UNKNOWN_SCHEDULE", field: "form", message: "Ese pago programado ya no existe." });
      const next = { ...settings, scheduled: settings.scheduled.map((candidate) => (candidate.id === scheduleId ? { ...candidate, nextDate: advanceDate(candidate.nextDate, candidate.frequency) } : candidate)) };
      await repository.saveSettings(next);
      return next;
    },

    /**
     * Cuadrar con lo contado: regresa lo apartado a libre (si se pide) y ajusta
     * cada cuenta contada a lo real. Todo junto o nada; el historial no se toca.
     * Después ya no hace falta el aviso de la migración.
     */
    async reconcile(input: ReconcileInput): Promise<{ movements: Movement[]; settings: LedgerSettings }> {
      const data = await requireStarted();
      const problem = checkCounts(data, input);
      if (problem) throw rule({ code: "INVALID_COUNT", field: "form", message: problem });
      const drafts = reconcileDrafts(data, input);
      const movements = drafts.length ? await addValidated(drafts) : [];
      const settings = normalizeSettings(data.settings);
      if (!settings.migrationNotice) return { movements, settings };
      const { migrationNotice: _notice, ...rest } = settings;
      await repository.saveSettings(rest);
      return { movements, settings: rest };
    },

    /** Cancela un movimiento registrando su inverso (el original no se toca). Un pago dividido se cancela completo. */
    async cancel(movementId: string, date: string): Promise<Movement[]> {
      const data = await requireStarted();
      const original = data.movements.find((movement) => movement.id === movementId);
      if (!original) throw rule({ code: "UNKNOWN_MOVEMENT", field: "form", message: "Ese movimiento no existe." });
      const reversed = new Set(data.movements.filter((movement) => movement.kind === "reversal").map((movement) => movement.reversalOf));
      const group = original.splitId ? data.movements.filter((movement) => movement.splitId === original.splitId && !reversed.has(movement.id)) : [original];
      if (!group.length || reversed.has(original.id)) throw rule({ code: "ALREADY_REVERSED", field: "form", message: "Ese movimiento ya está cancelado." });
      return addValidated(group.map((movement) => ({ kind: "reversal", date, concept: `Cancelación: ${movement.concept}`.slice(0, 80), amountMinor: movement.amountMinor, reversalOf: movement.id })));
    },

    /** Crea o edita una categoría (nombre único entre las activas, color, ícono y tope válidos). */
    async saveCategory(category: Category): Promise<Category> {
      const data = await requireStarted();
      const { budget, ...rest } = category;
      const clean: Category = { ...rest, name: category.name.trim(), ...(budget ? { budget } : {}) };
      const issue = checkCategory(clean, data.categories);
      if (issue) throw rule(issue);
      const existing = data.categories.find((candidate) => candidate.id === clean.id);
      const saved = existing ? { ...clean, archived: existing.archived } : { ...clean, order: nextOrder(data.categories), archived: false };
      await repository.putCategory(saved);
      return saved;
    },

    /** Archiva o reactiva una categoría (su historial se conserva). */
    async setCategoryArchived(categoryId: string, archived: boolean): Promise<Category> {
      const data = await requireStarted();
      const category = data.categories.find((candidate) => candidate.id === categoryId);
      if (!category) throw rule({ code: "UNKNOWN_CATEGORY", field: "form", message: "Esa categoría no existe." });
      if (archived) {
        const issue = checkArchiveCategory(category, normalizeSettings(data.settings));
        if (issue) throw rule(issue);
        if (data.categories.filter((candidate) => !candidate.archived && candidate.id !== categoryId).length === 0) {
          throw rule({ code: "PROTECTED", field: "form", message: "Necesitas al menos una categoría." });
        }
      } else {
        const issue = checkCategory({ ...category, archived: false }, data.categories);
        if (issue) throw rule(issue);
      }
      const saved = { ...category, archived };
      await repository.putCategory(saved);
      return saved;
    },

    /** Crea o edita un apartado. */
    async saveStash(stash: Stash): Promise<Stash> {
      const data = await requireStarted();
      const { goalMinor, ...rest } = stash;
      const clean: Stash = { ...rest, name: stash.name.trim(), ...(goalMinor ? { goalMinor } : {}) };
      const issue = checkStash(clean, data.stashes);
      if (issue) throw rule(issue);
      const existing = data.stashes.find((candidate) => candidate.id === clean.id);
      const saved = existing ? { ...clean, archived: existing.archived } : { ...clean, order: nextOrder(data.stashes), archived: false };
      await repository.putStash(saved);
      return saved;
    },

    /** Archiva un apartado vacío. */
    async archiveStash(stashId: string): Promise<Stash> {
      const data = await requireStarted();
      const stash = data.stashes.find((candidate) => candidate.id === stashId);
      if (!stash) throw rule({ code: "UNKNOWN_STASH", field: "form", message: "Ese apartado no existe." });
      const issue = checkArchiveStash(stashTotal(computeBalances(data), stashId));
      if (issue) throw rule(issue);
      const saved = { ...stash, archived: true };
      await repository.putStash(saved);
      return saved;
    },

    /** Ingresos recurrentes, pagos programados y preferencias (validados). */
    async saveSettings(settings: LedgerSettings): Promise<LedgerSettings> {
      const data = await requireStarted();
      const clean: LedgerSettings = {
        ...settings,
        recurringIncome: settings.recurringIncome.map((income) => ({ ...income, label: income.label.trim() })),
        scheduled: (settings.scheduled ?? []).map((schedule) => ({ ...schedule, label: schedule.label.trim() })),
      };
      if (!clean.migrationNotice) delete clean.migrationNotice;
      const issue = checkSettings(clean, data.accounts, data.categories);
      if (issue) throw rule({ code: "INVALID_SETTINGS", ...issue });
      await repository.saveSettings(clean);
      return clean;
    },

    /** Crea o edita una cuenta (efectivo, débito o tarjeta). El tipo de una cuenta no cambia. */
    async saveAccount(input: AccountInput): Promise<Account> {
      const data = await requireStarted();
      const existing = input.id ? data.accounts.find((account) => account.id === input.id) : undefined;
      if (input.id && !existing) throw rule({ code: "UNKNOWN_ACCOUNT", field: "form", message: "Esa cuenta no existe." });
      const kind = existing?.kind ?? input.kind;
      const issue = checkAccount({ ...input, kind }, data.accounts);
      if (issue) throw rule(issue);
      const card = kind === "credit" ? { card: { cutoffDay: input.cutoffDay ?? 0, paymentDays: input.paymentDays ?? 0, payFromAccountId: input.payFromAccountId ?? "" } } : {};
      const account: Account = { id: existing?.id ?? newId(), name: input.name.trim(), kind, archived: existing?.archived ?? false, ...card };
      await repository.putAccount(account);
      return account;
    },

    /** Archiva una cuenta vacía. Su historial se conserva. */
    async archiveAccount(accountId: string): Promise<Account> {
      const data = await requireStarted();
      const account = data.accounts.find((candidate) => candidate.id === accountId);
      if (!account) throw rule({ code: "UNKNOWN_ACCOUNT", field: "form", message: "Esa cuenta no existe." });
      const issue = checkArchiveAccount(account, data.accounts, computeBalances(data), normalizeSettings(data.settings));
      if (issue) throw rule(issue);
      const archived: Account = { ...account, archived: true };
      await repository.putAccount(archived);
      return archived;
    },
  };
}

export type LedgerService = ReturnType<typeof createLedgerService>;
