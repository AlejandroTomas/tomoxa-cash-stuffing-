/**
 * Freno de intentos de inicio de sesión por origen (en memoria del proceso).
 * Tras `MAX_FAILURES` fallos en la ventana, se bloquea hasta que la ventana pase.
 * En un servidor con varias instancias cada una lleva su cuenta: basta para
 * frenar a alguien probando contraseñas a mano o con un script simple.
 */
export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;

export function createLoginThrottle(now: () => number = Date.now) {
  const failures = new Map<string, number[]>();

  const recent = (key: string) => {
    const since = now() - WINDOW_MS;
    const list = (failures.get(key) ?? []).filter((time) => time > since);
    if (list.length) failures.set(key, list);
    else failures.delete(key);
    return list;
  };

  return {
    /** Minutos que faltan para volver a intentar (0 = puede intentar). */
    blockedFor(key: string): number {
      const list = recent(key);
      if (list.length < MAX_FAILURES) return 0;
      return Math.max(1, Math.ceil((list[0] + WINDOW_MS - now()) / 60000));
    },
    fail(key: string) {
      failures.set(key, [...recent(key), now()]);
    },
    succeed(key: string) {
      failures.delete(key);
    },
  };
}

export const loginThrottle = createLoginThrottle();
