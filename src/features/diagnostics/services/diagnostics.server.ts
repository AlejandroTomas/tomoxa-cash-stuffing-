import "server-only";

import type { ClientError, StoredClientError } from "../domain/clientError";
import { mongoDiagnosticsRepository, type DiagnosticsRepository } from "../repositories/diagnostics.mongo";

/** Cuánto se guarda cada error antes de que Mongo lo borre solo. */
export const RETENTION_DAYS = 90;
/** Cuántos se muestran (los más recientes). */
export const LIST_LIMIT = 300;

interface Deps {
  repository: DiagnosticsRepository;
  now: () => Date;
}

/** Reglas del lado del servidor para los errores de los dispositivos. */
export function createDiagnosticsServer({ repository, now }: Deps) {
  return {
    /** Guarda lo que mandó un dispositivo, firmado con quien tenía la sesión. */
    save(username: string, reports: readonly ClientError[]): Promise<number> {
      const received = now();
      const expiresAt = new Date(received.getTime() + RETENTION_DAYS * 86_400_000);
      const receivedAt = received.toISOString();
      // Un reloj adelantado en el teléfono no debe poner sus errores arriba de todo para siempre.
      const notAfterNow = (iso: string) => (Date.parse(iso) > received.getTime() ? receivedAt : iso);
      return repository.save(
        reports.map((report) => ({ ...report, firstAt: notAfterNow(report.firstAt), lastAt: notAfterNow(report.lastAt), username, receivedAt, expiresAt })),
      );
    },
    list: (): Promise<StoredClientError[]> => repository.list(LIST_LIMIT),
    clear: (): Promise<number> => repository.clear(),
  };
}

export const diagnosticsServer = createDiagnosticsServer({ repository: mongoDiagnosticsRepository, now: () => new Date() });
