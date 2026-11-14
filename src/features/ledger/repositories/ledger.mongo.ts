import "server-only";

import type { ClientSession, Collection, Db, Document } from "mongodb";
import { inTransaction, mongoDb } from "@/core/db/mongo";
import type { Account, Envelope, LedgerSettings, Movement } from "../domain/types";
import type { LedgerContents, LedgerData, LedgerRepository } from "./ledger.repository";

/**
 * El libro compartido en MongoDB (base `MONGODB_DB`, por defecto "ahorroxa").
 * Una colección por tipo; el `_id` de cada documento es el `id` del dominio.
 *
 * - accounts, envelopes, movements: un documento por registro.
 * - meta: `{ _id: "settings", value }` y `{ _id: "startedAt", value }`.
 */

type Stored<T extends { id: string }> = Omit<T, "id"> & { _id: string };
interface MetaDoc {
  _id: "settings" | "startedAt";
  value: unknown;
}

const toDoc = <T extends { id: string }>({ id, ...rest }: T): Stored<T> => ({ _id: id, ...rest }) as Stored<T>;
const fromDoc = <T extends { id: string }>({ _id, ...rest }: Stored<T>): T => ({ id: _id, ...rest }) as unknown as T;

function collections(db: Db) {
  return {
    accounts: db.collection<Stored<Account>>("accounts"),
    envelopes: db.collection<Stored<Envelope>>("envelopes"),
    movements: db.collection<Stored<Movement>>("movements"),
    meta: db.collection<MetaDoc>("meta"),
  };
}

let indexes: Promise<unknown> | null = null;
/** Índices (una vez por proceso): orden de registro y de sobres. */
function ensureIndexes(db: Db) {
  indexes ??= Promise.all([collections(db).movements.createIndex({ createdAt: 1 }), collections(db).envelopes.createIndex({ order: 1 })]).catch((error: unknown) => {
    indexes = null;
    throw error;
  });
  return indexes;
}

async function open() {
  const db = await mongoDb();
  await ensureIndexes(db);
  return collections(db);
}

const upsert = <T extends Document & { _id: string }>(collection: Collection<T>, doc: T, session?: ClientSession) =>
  // El filtro por _id es exacto; el cast es porque el driver no estrecha Filter<T> con genéricos.
  collection.replaceOne({ _id: doc._id } as never, doc, { upsert: true, session });

export const mongoLedgerRepository: LedgerRepository = {
  async loadAll(): Promise<LedgerData> {
    const c = await open();
    const [accounts, envelopes, movements, settings] = await Promise.all([
      c.accounts.find().toArray(),
      c.envelopes.find().sort({ order: 1 }).toArray(),
      c.movements.find().sort({ createdAt: 1, _id: 1 }).toArray(),
      c.meta.findOne({ _id: "settings" }),
    ]);
    return {
      accounts: accounts.map((doc) => fromDoc<Account>(doc)),
      envelopes: envelopes.map((doc) => fromDoc<Envelope>(doc)),
      movements: movements.map((doc) => fromDoc<Movement>(doc)),
      settings: (settings?.value as LedgerSettings | undefined) ?? null,
    };
  },

  async isStarted(): Promise<boolean> {
    const c = await open();
    return Boolean(await c.meta.findOne({ _id: "startedAt" }));
  },

  async replaceAll(data: LedgerContents, at: string): Promise<void> {
    const c = await open();
    await inTransaction(async (session) => {
      // En una transacción las operaciones van una tras otra (Mongo no admite paralelas en la misma sesión).
      await c.accounts.deleteMany({}, { session });
      await c.envelopes.deleteMany({}, { session });
      await c.movements.deleteMany({}, { session });
      await c.meta.deleteMany({}, { session });
      if (data.accounts.length) await c.accounts.insertMany(data.accounts.map(toDoc), { session });
      if (data.envelopes.length) await c.envelopes.insertMany(data.envelopes.map(toDoc), { session });
      if (data.movements.length) await c.movements.insertMany(data.movements.map(toDoc), { session });
      await c.meta.insertMany(
        [
          { _id: "settings", value: data.settings },
          { _id: "startedAt", value: at },
        ],
        { session },
      );
    });
  },

  async addMovement(movement: Movement): Promise<void> {
    const c = await open();
    await c.movements.insertOne(toDoc(movement));
  },

  async addMovements(movements: readonly Movement[]): Promise<void> {
    const c = await open();
    await inTransaction((session) => c.movements.insertMany(movements.map(toDoc), { session }));
  },

  async putAccountWithEnvelope(account: Account, envelope: Envelope | null): Promise<void> {
    const c = await open();
    await inTransaction(async (session) => {
      await upsert(c.accounts, toDoc(account), session);
      if (envelope) await upsert(c.envelopes, toDoc(envelope), session);
    });
  },

  async putEnvelope(envelope: Envelope): Promise<void> {
    const c = await open();
    await upsert(c.envelopes, toDoc(envelope));
  },

  async putAccount(account: Account): Promise<void> {
    const c = await open();
    await upsert(c.accounts, toDoc(account));
  },

  async saveSettings(settings: LedgerSettings): Promise<void> {
    const c = await open();
    await upsert(c.meta, { _id: "settings", value: settings });
  },
};
