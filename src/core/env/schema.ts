import { z } from "zod";

/**
 * Esquemas de las variables de entorno.
 *
 * - `publicSchema`: variables `NEXT_PUBLIC_*`. Next las incrusta en el bundle del
 *   navegador al hacer `next build`, así que NUNCA pongas un secreto aquí.
 * - `serverSchema`: secretos y configuración solo de servidor.
 */
export const publicSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default("Ahorroxa"),
});

/** Un usuario de la app: `usuario:Nombre visible:hash` (el hash lo genera `pnpm users:hash`). */
export interface AuthUser {
  username: string;
  name: string;
  passwordHash: string;
}

const USERNAME = /^[a-z0-9._-]{3,32}$/;
const PASSWORD_HASH = /^scrypt\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/**
 * `AUTH_USERS="alejandro:Alejandro:scrypt.sal.hash,familia:Familia:scrypt.sal.hash"`.
 * Sin `$` a propósito: Next expande `$VAR` dentro de los `.env`.
 */
export const authUsersSchema = z
  .string()
  .min(1, "Falta AUTH_USERS")
  .transform((value, context): AuthUser[] => {
    const users: AuthUser[] = [];
    for (const entry of value.split(",").map((part) => part.trim()).filter(Boolean)) {
      const [username = "", name = "", passwordHash = ""] = entry.split(":");
      if (!USERNAME.test(username) || !name.trim() || !PASSWORD_HASH.test(passwordHash)) {
        context.addIssue({ code: "custom", message: `usuario mal escrito ("${username || entry.slice(0, 12)}…"): usa usuario:Nombre:hash` });
        return z.NEVER;
      }
      users.push({ username, name: name.trim(), passwordHash });
    }
    if (!users.length) {
      context.addIssue({ code: "custom", message: "define al menos un usuario" });
      return z.NEVER;
    }
    if (new Set(users.map((user) => user.username)).size !== users.length) {
      context.addIssue({ code: "custom", message: "hay usuarios repetidos" });
      return z.NEVER;
    }
    return users;
  });

export const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  /** Cadena de conexión de MongoDB Atlas (con usuario y contraseña de la base). */
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, "MONGODB_URI debe empezar con mongodb:// o mongodb+srv://"),
  /** Nombre de la base dentro del clúster. */
  MONGODB_DB: z.string().regex(/^[A-Za-z0-9_-]{1,38}$/).default("ahorroxa"),
  /** Firma de las cookies de sesión. Cambiarlo cierra la sesión de todos. */
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET debe tener al menos 32 caracteres"),
  AUTH_USERS: authUsersSchema,
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

/** Valida y lanza un error legible que nombra cada variable inválida. */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined>,
  label: string,
): z.infer<T> {
  // Una variable declarada vacía en `.env` (`FOO=`) cuenta como no definida.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== ""),
  );
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Variables de entorno ${label} inválidas → ${problems}. Revisa tu .env.`);
  }
  return parsed.data;
}
