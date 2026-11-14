import "server-only";

import type { Db } from "mongodb";
import { mongoDb } from "@/core/db/mongo";
import type { StoredClientError } from "../domain/clientError";

/**
 * Colección `client_errors`: un documento por reporte (`_id` = id del
 * dispositivo, así reenviar el mismo no lo duplica). `expiresAt` lo borra
 * Mongo solo (índice TTL).
 */
interface ClientErrorDoc extends Omit<StoredClientError, "id"> {
  _id: string;
  expiresAt: Date;
}

const collection = (db: Db) => db.collection<ClientErrorDoc>("client_errors");

let indexes: Promise<unknown> | null = null;
function ensureIndexes(db: Db) {
  indexes ??= Promise.all([collection(db).createIndex({ lastAt: -1 }), collection(db).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })]).catch((error: unknown) => {
    indexes = null;
    throw error;
  });
  return indexes;
}

async function open() {
  const db = await mongoDb();
  await ensureIndexes(db);
  return collection(db);
}

export const mongoDiagnosticsRepository = {
  /** Guarda o actualiza (el mismo reporte puede llegar otra vez con más repeticiones). */
  async save(reports: readonly (StoredClientError & { expiresAt: Date })[]): Promise<number> {
    if (reports.length === 0) return 0;
    const c = await open();
    await c.bulkWrite(
      reports.map(({ id, ...rest }) => ({
        replaceOne: { filter: { _id: id }, replacement: rest, upsert: true },
      })),
      { ordered: false },
    );
    return reports.length;
  },

  /** Los más recientes primero. */
  async list(limit: number): Promise<StoredClientError[]> {
    const c = await open();
    const docs = await c.find({}, { projection: { expiresAt: 0 } }).sort({ lastAt: -1 }).limit(limit).toArray();
    return docs.map(({ _id, ...rest }) => ({ id: _id, ...rest }) as StoredClientError);
  },

  async clear(): Promise<number> {
    const c = await open();
    return (await c.deleteMany({})).deletedCount;
  },
};

export type DiagnosticsRepository = typeof mongoDiagnosticsRepository;
