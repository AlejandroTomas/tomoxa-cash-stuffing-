import { http } from "@/core/http/client";
import type { ClientError, StoredClientError } from "../domain/clientError";

/** Errores de los dispositivos a través de la API propia (`app/api/diagnostics/**`). */
export const diagnosticsApiRepository = {
  send: (reports: readonly ClientError[]) => http.post<{ saved: number }>("/api/diagnostics/errors", { reports }),
  list: () => http.get<StoredClientError[]>("/api/diagnostics/errors"),
  clear: () => http.delete<{ deleted: number }>("/api/diagnostics/errors"),
};
