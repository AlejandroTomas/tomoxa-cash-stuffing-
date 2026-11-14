import { authUsersSchema } from "@/core/env/schema";
import { generatePassword, hashPassword, verifyPassword } from "../password";
import { cookieFrom, createSessionToken, readSessionToken, SESSION_MAX_AGE_SECONDS } from "../session";
import { createLoginThrottle, MAX_FAILURES, WINDOW_MS } from "../throttle";

const SECRET = "x".repeat(40);

describe("contraseñas", () => {
  it("verifica la correcta y rechaza las demás", async () => {
    const hash = await hashPassword("abc-123");
    expect(hash).toMatch(/^scrypt\.[\w-]+\.[\w-]+$/);
    expect(await verifyPassword("abc-123", hash)).toBe(true);
    expect(await verifyPassword("abc-124", hash)).toBe(false);
    expect(await verifyPassword("abc-123", "basura")).toBe(false);
  });

  it("genera contraseñas legibles y distintas", () => {
    const a = generatePassword();
    expect(a).toMatch(/^[A-Za-z2-9]{5}(-[A-Za-z2-9]{5}){3}$/);
    expect(a).not.toBe(generatePassword());
  });
});

describe("sesión firmada", () => {
  it("se lee mientras no venza y con la misma firma", () => {
    const now = Date.UTC(2026, 10, 13);
    const token = createSessionToken("alejandro", SECRET, now);
    expect(readSessionToken(token, SECRET, now)).toMatchObject({ username: "alejandro" });
    expect(readSessionToken(token, SECRET, now + (SESSION_MAX_AGE_SECONDS + 1) * 1000)).toBeNull();
    expect(readSessionToken(token, "y".repeat(40), now)).toBeNull();
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ username: "otro", exp: 9e9 })).toString("base64url");
    expect(readSessionToken(`${forged}.${signature}`, SECRET, now)).toBeNull();
    expect(readSessionToken(`${payload}.`, SECRET, now)).toBeNull();
    expect(readSessionToken(undefined, SECRET, now)).toBeNull();
  });

  it("lee la cookie de la cabecera", () => {
    expect(cookieFrom("a=1; ahorroxa_session=abc.def; b=2", "ahorroxa_session")).toBe("abc.def");
    expect(cookieFrom(null, "x")).toBeUndefined();
  });
});

describe("freno de intentos", () => {
  it("bloquea tras varios fallos y se libera al pasar la ventana", () => {
    let now = 0;
    const throttle = createLoginThrottle(() => now);
    for (let i = 0; i < MAX_FAILURES; i++) throttle.fail("ip");
    expect(throttle.blockedFor("ip")).toBe(15);
    expect(throttle.blockedFor("otra")).toBe(0);
    now = WINDOW_MS + 1;
    expect(throttle.blockedFor("ip")).toBe(0);
  });
});

describe("AUTH_USERS", () => {
  const hash = "scrypt.c2FsdA.aGFzaA";
  it("lee usuario:Nombre:hash separados por coma", () => {
    expect(authUsersSchema.parse(`alejandro:Alejandro:${hash}, familia:Familia:${hash}`)).toEqual([
      { username: "alejandro", name: "Alejandro", passwordHash: hash },
      { username: "familia", name: "Familia", passwordHash: hash },
    ]);
  });
  it("rechaza mal escritos y repetidos", () => {
    expect(authUsersSchema.safeParse("Alejandro:A:x").success).toBe(false);
    expect(authUsersSchema.safeParse(`a12:A:${hash},a12:B:${hash}`).success).toBe(false);
  });
});
