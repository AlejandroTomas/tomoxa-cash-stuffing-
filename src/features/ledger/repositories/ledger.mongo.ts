import "server-only";

import type { ClientSession, Collection, Db, Document } from "mongodb";
import { inTransaction, mongoDb } from "@/core/db/mongo";
import type { LegacyAccount, LegacyContents, LegacyEnvelope, LegacyMovement, LegacySettings } from "../domain/legacy";
import type { Account, Category, LedgerSettings, Movement, Stash } from "../domain/types";
import type { LedgerContents, LedgerData, LedgerRepository, LedgerStatus } from "./ledger.repository";

/**
 * El libro compartido en MongoDB (base `MONGODB_DB`, por defecto "ahorroxa").
 * Una colección por tipo; el `_id` de cada documento es el `id` del dominio.
 *
 * - accounts, categories, stashes, movements: un documento por registro.
 * - meta: `{ _id: "settings" | "startedAt" | "schema", value }`.
 *
 * Libro de sobres (versión 1): tenía `envelopes` y meta sin `schema`. Al
 * migrarlo, `replaceAll` copia antes sus colecciones a `v1_accounts`,
 * `v1_envelopes`, `v1_movements` y `v1_meta` (una sola vez) para poder volver atrás.
 */

export const SCHEMA_VERSION = 2;

type Stored<T extends { id: string }> = Omit<T, "id"> & { _id: string };
interface MetaDoc {
  _id: "settings" | "startedAt" | "schema";
  value: unknown;
}

const toDoc = <T extends { id: string }>({ id, ...rest }: T): Stored<T> => ({ _id: id, ...rest }) as Stored<T>;
const fromDoc = <T extends { id: string }>({ _id, ...rest }: Stored<T>): T => ({ id: _id, ...rest }) as unknown as T;

function collections(db: Db) {
  return {
    accounts: db.collection<Stored<Account>>("accounts"),
    categories: db.collection<Stored<Category>>("categories"),
    stashes: db.collection<Stored<Stash>>("stashes"),
    movements: db.collection<Stored<Movement>>("movements"),
    meta: db.collection<MetaDoc>("meta"),
    /** Del libro de sobres. */
    envelopes: db.collection<Stored<LegacyEnvelope>>("envelopes"),
  };
}

let indexes: Promise<unknown> | null = null;
/** Índices (una vez por proceso): orden de registro y de categorías. */
function ensureIndexes(db: Db) {
  indexes ??= Promise.all([collections(db).movements.createIndex({ createdAt: 1 }), collections(db).categories.createIndex({ order: 1 })]).catch((error: unknown) => {
    indexes = null;
    throw error;
  });
  return indexes;
}

async function open() {
  const db = await mongoDb();
  await ensureIndexes(db);
  return { db, c: collections(db) };
}

const upsert = <T extends Document & { _id: string }>(collection: Collection<T>, doc: T, session?: ClientSession) =>
  // El filtro por _id es exacto; el cast es porque el driver no estrecha Filter<T> con genéricos.
  collection.replaceOne({ _id: doc._id } as never, doc, { upsert: true, session });

/** Copia el libro de sobres a `v1_*` (si no se había copiado ya). */
async function archiveLegacy(db: Db, session: ClientSession) {
  if (await db.collection("v1_meta").findOne({}, { session })) return;
  for (const name of ["accounts", "envelopes", "movements", "meta"]) {
    const docs = await db.collection(name).find({}, { session }).toArray();
    if (docs.length) await db.collection(`v1_${name}`).insertMany(docs, { session });
  }
}

export const mongoLedgerRepository: LedgerRepository = {
  async status(): Promise<LedgerStatus> {
    const { c } = await open();
    const [started, schema] = await Promise.all([c.meta.findOne({ _id: "startedAt" }), c.meta.findOne({ _id: "schema" })]);
    if (!started) return "none";
    return schema?.value === SCHEMA_VERSION ? "current" : "legacy";
  },

  async loadAll(): Promise<LedgerData> {
    const { c } = await open();
    const [accounts, categories, stashes, movements, settings] = await Promise.all([
      c.accounts.find().toArray(),
      c.categories.find().sort({ order: 1 }).toArray(),
      c.stashes.find().sort({ order: 1 }).toArray(),
      c.movements.find().sort({ createdAt: 1, _id: 1 }).toArray(),
      c.meta.findOne({ _id: "settings" }),
    ]);
    return {
      accounts: accounts.map((doc) => fromDoc<Account>(doc)),
      categories: categories.map((doc) => fromDoc<Category>(doc)),
      stashes: stashes.map((doc) => fromDoc<Stash>(doc)),
      movements: movements.map((doc) => fromDoc<Movement>(doc)),
      settings: (settings?.value as LedgerSettings | undefined) ?? null,
    };
  },

  async loadLegacy(): Promise<LegacyContents> {
    const { db, c } = await open();
    const [accounts, envelopes, movements, settings] = await Promise.all([
      db.collection<Stored<LegacyAccount>>("accounts").find().toArray(),
      c.envelopes.find().sort({ order: 1 }).toArray(),
      db.collection<Stored<LegacyMovement>>("movements").find().sort({ createdAt: 1, _id: 1 }).toArray(),
      c.meta.findOne({ _id: "settings" }),
    ]);
    return {
      accounts: accounts.map((doc) => fromDoc<LegacyAccount>(doc)),
      envelopes: envelopes.map((doc) => fromDoc<LegacyEnvelope>(doc)),
      movements: movements.map((doc) => fromDoc<LegacyMovement>(doc)),
      settings: (settings?.value as LegacySettings | undefined) ?? null,
    };
  },

  async replaceAll(data: LedgerContents, at: string): Promise<void> {
    const { db, c } = await open();
    await inTransaction(async (session) => {
      // En una transacción las operaciones van una tras otra (Mongo no admite paralelas en la misma sesión).
      const schema = await c.meta.findOne({ _id: "schema" }, { session });
      const started = await c.meta.findOne({ _id: "startedAt" }, { session });
      if (started && schema?.value !== SCHEMA_VERSION) await archiveLegacy(db, session);
      await c.accounts.deleteMany({}, { session });
      await c.categories.deleteMany({}, { session });
      await c.stashes.deleteMany({}, { session });
      await c.movements.deleteMany({}, { session });
      await c.envelopes.deleteMany({}, { session });
      await c.meta.deleteMany({}, { session });
      if (data.accounts.length) await c.accounts.insertMany(data.accounts.map(toDoc), { session });
      if (data.categories.length) await c.categories.insertMany(data.categories.map(toDoc), { session });
      if (data.stashes.length) await c.stashes.insertMany(data.stashes.map(toDoc), { session });
      if (data.movements.length) await c.movements.insertMany(data.movements.map(toDoc), { session });
      await c.meta.insertMany(
        [
          { _id: "settings", value: data.settings },
          { _id: "startedAt", value: at },
          { _id: "schema", value: SCHEMA_VERSION },
        ],
        { session },
      );
    });
  },

  async addMovements(movements: readonly Movement[]): Promise<void> {
    const { c } = await open();
    if (movements.length === 1) {
      await c.movements.insertOne(toDoc(movements[0]));
      return;
    }
    await inTransaction((session) => c.movements.insertMany(movements.map(toDoc), { session }));
  },

  async putAccount(account: Account): Promise<void> {
    const { c } = await open();
    await upsert(c.accounts, toDoc(account));
  },

  async putCategory(category: Category): Promise<void> {
    const { c } = await open();
    await upsert(c.categories, toDoc(category));
  },

  async putStash(stash: Stash): Promise<void> {
    const { c } = await open();
    await upsert(c.stashes, toDoc(stash));
  },

  async saveSettings(settings: LedgerSettings): Promise<void> {
    const { c } = await open();
    await upsert(c.meta, { _id: "settings", value: settings });
  },
};
