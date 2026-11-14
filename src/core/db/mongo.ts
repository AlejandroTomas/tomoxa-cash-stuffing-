import "server-only";

import { MongoClient, type ClientSession, type Db } from "mongodb";
import { serverEnv } from "@/core/env/server";

/**
 * Conexión a MongoDB Atlas. Un solo `MongoClient` por proceso (guardado en
 * `globalThis` para que el recargado en caliente de desarrollo no abra una
 * conexión nueva en cada cambio). Los repositorios piden la base con `mongoDb()`.
 */
const globalForMongo = globalThis as typeof globalThis & { __ahorroxaMongo?: Promise<MongoClient> };

function client(): Promise<MongoClient> {
  globalForMongo.__ahorroxaMongo ??= new MongoClient(serverEnv().MONGODB_URI, {
    appName: "ahorroxa",
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  })
    .connect()
    .catch((error: unknown) => {
      // Si falla la primera conexión, la siguiente petición vuelve a intentarlo.
      globalForMongo.__ahorroxaMongo = undefined;
      throw error;
    });
  return globalForMongo.__ahorroxaMongo;
}

export async function mongoDb(): Promise<Db> {
  return (await client()).db(serverEnv().MONGODB_DB);
}

/** Corre `work` en una transacción: todo o nada (Atlas siempre es un replica set). */
export async function inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = (await client()).startSession();
  try {
    return await session.withTransaction(work);
  } finally {
    await session.endSession();
  }
}
