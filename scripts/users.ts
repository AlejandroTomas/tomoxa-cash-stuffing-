/* eslint-disable no-console -- script de terminal: imprime las contraseñas. */
/**
 * Genera usuarios para AUTH_USERS (sin registro: la app es personal).
 *
 *   pnpm users alejandro:Alejandro familia:Familia edith:Edith
 *
 * Imprime una contraseña nueva por usuario (guárdala: no se puede recuperar) y
 * la línea AUTH_USERS lista para `.env.local` o la configuración del hosting.
 * Para cambiar una contraseña, vuelve a correrlo y reemplaza la línea.
 */
import { generatePassword, hashPassword } from "../src/core/auth/password.ts";

const entries = process.argv.slice(2);
if (!entries.length) {
  console.error("Uso: pnpm users usuario:Nombre [usuario2:Nombre2 …]");
  process.exit(1);
}

const lines: string[] = [];
for (const entry of entries) {
  const [username, name = username] = entry.split(":");
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    console.error(`Usuario inválido: "${username}" (minúsculas, números, . _ -; de 3 a 32).`);
    process.exit(1);
  }
  const password = generatePassword();
  lines.push(`${username}:${name}:${await hashPassword(password)}`);
  console.log(`${username.padEnd(14)} ${password}`);
}
console.log(`\nAUTH_USERS=${lines.join(",")}`);
