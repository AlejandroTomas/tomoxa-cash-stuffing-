import { NextResponse, type NextRequest } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/core/auth/session";
import { serverEnv } from "@/core/env/server";

/**
 * Puerta de la app: sin sesión válida, cualquier página manda a /login (y de
 * regreso a donde iba). Con sesión, /login manda al inicio. La API no pasa por
 * aquí: cada Route Handler privado exige su sesión con `requireUser`.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = readSessionToken(request.cookies.get(SESSION_COOKIE)?.value, serverEnv().AUTH_SECRET);
  const onLogin = pathname === "/login";

  if (!session && !onLogin) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }
  if (session && onLogin) return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Todo menos la API, los archivos de Next y los archivos públicos (íconos, manifest, service worker).
    "/((?!api|_next/static|_next/image|manifest.webmanifest|sw.js|favicon|icon|apple-icon|web-app-manifest|assets|.*\\.(?:png|svg|ico|jpg|jpeg|webp|js|css|txt|woff2?)$).*)",
  ],
};
