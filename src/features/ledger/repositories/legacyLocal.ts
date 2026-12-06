import Dexie, { type EntityTable } from "dexie";
import type { LegacyAccount, LegacyContents, LegacyEnvelope, LegacyMovement, LegacySettings } from "../domain/legacy";

interface MetaRow {
  key: "seededAt" | "settings";
  value: string | LegacySettings;
}

/**
 * El libro de la primera versión, que vivía solo en el navegador (IndexedDB).
 * Ya solo se lee: si quedó uno, la app ofrece subirlo (se migra en el servidor
 * como cualquier respaldo de sobres). Nunca edites la versión publicada.
 */
class LegacyLedgerDatabase extends Dexie {
  accounts!: EntityTable<LegacyAccount, "id">;
  envelopes!: EntityTable<LegacyEnvelope, "id">;
  movements!: EntityTable<LegacyMovement, "id">;
  meta!: EntityTable<MetaRow, "key">;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      accounts: "id, kind",
      envelopes: "id, order",
      movements: "id, date, createdAt, kind, accountId, toAccountId, envelopeId, toEnvelopeId, reversalOf",
      meta: "key",
    });
  }
}

/** Nombre de la base en el dispositivo. No se renombra: cambiarlo dejaría atrás los datos guardados. */
export const LEGACY_DB_NAME = "aurora-ledger";

let instance: LegacyLedgerDatabase | null = null;
const database = () => (instance ??= new LegacyLedgerDatabase(LEGACY_DB_NAME));

/** El libro de sobres que quedó en este navegador, o `null` si no hay. */
export async function readLocalLegacyLedger(): Promise<LegacyContents | null> {
  const db = database();
  if (!(await db.meta.get("seededAt"))) return null;
  const [accounts, envelopes, movements, settings] = await Promise.all([db.accounts.toArray(), db.envelopes.orderBy("order").toArray(), db.movements.orderBy("createdAt").toArray(), db.meta.get("settings")]);
  return { accounts, envelopes, movements, settings: (settings?.value as LegacySettings | undefined) ?? null };
}
