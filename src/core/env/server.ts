import "server-only";
import { parseEnv, serverSchema, type ServerEnv } from "./schema";

/**
 * Variables de servidor. Importar este archivo desde un componente cliente
 * rompe el build a propósito (`server-only`): así un secreto no puede terminar
 * en el bundle del navegador.
 *
 * Se validan al primer uso (no al importar): `next build` recorre las rutas sin
 * necesitar la base ni los usuarios, y el error sale en la primera petición.
 */
let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= parseEnv(serverSchema, process.env, "de servidor");
  return cached;
}

export const isDev = process.env.NODE_ENV === "development";
