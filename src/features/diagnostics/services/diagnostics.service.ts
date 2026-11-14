import type { StoredClientError } from "../domain/clientError";
import { diagnosticsApiRepository } from "../repositories/diagnostics.api";
import { errorOutbox } from "./errorOutbox.service";

/** services/: ver y limpiar los errores de todos los dispositivos. */
export const diagnosticsService = {
  /** Primero sube lo pendiente de este dispositivo, luego lee lo de todos. */
  async list(): Promise<StoredClientError[]> {
    await errorOutbox.flush();
    return diagnosticsApiRepository.list();
  },

  /** Un error de prueba desde este dispositivo, para comprobar que llegan. */
  async sendTest(): Promise<StoredClientError[]> {
    errorOutbox.capture({ kind: "error", context: "diagnostics.test", name: "TestError", message: "Error de prueba enviado desde Ajustes." });
    return diagnosticsService.list();
  },

  async clear(): Promise<StoredClientError[]> {
    await diagnosticsApiRepository.clear();
    return [];
  },
};
