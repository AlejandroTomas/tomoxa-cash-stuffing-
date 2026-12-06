<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

---

# Ahorroxa — archivo de inicio

Libro de dinero personal y compartido: un libro en línea (MongoDB) para usuarios
fijos (hoy: alejandro, edith y familia para la PC). **Efectivo y débito por
separado**, categorías con tope semanal (solo una métrica), apartados (Ahorros) y
lo que se debe en tarjetas reservado solo en el débito; reportes, pagos
programados e importación de estados de cuenta. Lo que no se negocia es la
arquitectura por capas y el sistema de diseño.

Stack: Next 16 (App Router) · React 19 · TypeScript estricto · Tailwind v4 +
shadcn/ui (Radix) · Redux Toolkit · Zod · Jest · pnpm ·
MongoDB (driver oficial) · Dexie (solo para leer el libro viejo del navegador).

```bash
pnpm install
cp .env.example .env.local   # MONGODB_URI, AUTH_SECRET, AUTH_USERS (validados en src/core/env/schema.ts)
pnpm users alejandro:Alejandro familia:Familia edith:Edith   # contraseñas nuevas → línea AUTH_USERS
pnpm dev                     # http://localhost:3000
pnpm verify                  # tipos + lint + tests. Antes de cada commit.
pnpm build                   # además detecta lo que tsc no (p. ej. server-only en el cliente)
```

## 1. Qué hay

| Módulo | Para qué |
|---|---|
| **Espacio de trabajo** (`app/(app)/layout.tsx`, `features/workspace`) | La ventana: menú lateral por grupos (escritorio) o barra de pestañas con el `+` en un hueco (teléfono), barra con ⌘K, avisos y usuario; sincroniza el libro cada 30 s; diálogos globales (registrar, empezar) |
| **Páginas** (`features/ledger/components/<página>`) | Mi semana `/`, Movimientos (`/movimientos`, `/movimientos/importar`), Dinero `/dinero` (efectivo, débito, tarjetas y apartados; `/dinero/cuadrar` para cuadrar con lo contado), Categorías y topes `/categorias`, Programados, Reportes, Ajustes. `/sobres`, `/cuentas` y `/organizer` redirigen |
| **Libro** (`features/ledger`) | Cuentas, categorías, apartados, movimientos, tarjetas, MSI, topes, programados, reportes, importar/exportar, respaldo y la migración del libro de sobres. Reglas en el servidor, datos en MongoDB. Guía: su `README.md` |
| **Sesión** (`features/auth`, `core/auth`, `src/proxy.ts`) | Usuarios fijos en `AUTH_USERS` (sin registro), contraseñas scrypt, cookie firmada 60 días, freno de intentos. `proxy.ts` manda a `/login` sin sesión |
| **Errores de los dispositivos** (`features/diagnostics`) | Cada navegador guarda sus errores en una outbox (localStorage) y los sube a Mongo (`client_errors`, se borran solos a los 90 días): lo de `reportError`, excepciones sin atrapar y cierres de golpe de la pestaña. Se ven en Ajustes → Errores desde cualquier dispositivo. Guía: su `README.md` |
| **API propia** (`app/api/**`) | `auth/*`, `ledger/*`, `diagnostics/errors` (todas exigen sesión con `requireUser`) y `health` |
| **Marca** | `src/app/icon.svg` (favicon e íconos de la app, de ahí salen los PNG y el `.ico` de `public/`), `AhorroxaMark` en la barra, `app/manifest.ts`, `NEXT_PUBLIC_APP_NAME` |

Nombres internos que **no se renombran** aunque digan "aurora": la base
IndexedDB `aurora-ledger` (de ahí se sube el libro viejo) y el formato de los
respaldos de la versión de sobres (`app: "aurora-ledger"`, v1: se siguen importando, migrados).

**Secretos:** `.env.local` nunca se sube (`.gitignore: .env*`). En el hosting se
configuran las mismas variables. Si una contraseña de la base se filtra, cámbiala
en Atlas y actualiza `MONGODB_URI`.

**Agregar:**
- Variables de entorno → `src/core/env/schema.ts` (públicas con `NEXT_PUBLIC_`, nunca secretos).
- Destino de errores (Sentry, etc.) → `registerErrorSink()` de `core/logger`, en el arranque.
- Títulos de módulo en las alertas de error → `MODULE_TITLES` en `src/store/index.ts`.
- Formularios → `react-hook-form` + `@hookform/resolvers/zod` (ya instalados).
- Primitivas de UI → `pnpm dlx shadcn@latest add <componente>` (nunca otra librería de UI).
- Un feature nuevo → copia la forma de `features/ledger` (repositories → services → actions → slice/selector).

## 2. Arquitectura (obligatoria)

Documento completo: **`.ia/context/arquitectura-en-capas.md`** — léelo antes de
crear un módulo.

```
src/app/          rutas delgadas · app/api/** = backend (Route Handlers)
src/features/<x>/ un dominio: repositories → services → actions → slice/selector · domain · errors · components
src/components/   UI sin dominio (ui/ = shadcn)
src/core/         infraestructura: errors, logger, env, http (cliente y servidor), auth, db (Mongo), toast, alert
src/components/shell/  la ventana sin dominio: AppShell, Sidebar, BottomNav (teléfono), CommandPalette, Page/PageHeader, SegmentedControl, StatTile
src/store/        Redux: loadingSlice, wrapper de thunks, middleware de errores
```

```
componente → thunk → service → repository → core/http → app/api/** → service (reglas) → repository (Mongo)
```

Lo esencial (ESLint hace cumplir lo marcado con *):

- *El componente no toca datos (`core/http`, `fetch`): eso va en un `repositories/`.
- *Un feature no importa `repositories/` ni `actions/` de otro; `core/` no importa nada de arriba; `components/` no conoce features.
- Las reglas de negocio van en `services/` y fallan con errores tipados (`core/errors`).
- Todo thunk con `createAsyncThunkWithErrorHandling`, `typePrefix` único (`"orders/fetch"`).
- Loading con `selectIsLoading(thunk)`, no en el slice. Los errores de thunks se muestran solos.
- *Sin `console.log` (usa `reportError`) y *sin `any`.
- `AppError.message` es lo único que ve el usuario; el detalle técnico va en `debugMessage`.

Crear un feature: sigue la forma de `src/features/ledger`.

## 3. Sistema de diseño (obligatorio)

Especificación: **`.ia/context/sistema-diseno.md`**. En corto:

- **Siempre** las primitivas de `src/components/ui` (shadcn new-york + Radix). No se
  agrega otra librería de componentes.
- Colores **por token** (`bg-card`, `text-muted-foreground`, `border-border`),
  nunca fijos (`bg-white`, `text-gray-500`): el tema oscuro es por clase y se rompen.
- Radios de la escala (`rounded-lg`…), nunca arbitrarios. `tabular-nums` en números.
- Antes de crear un componente, revisa la tabla "Piezas ya construidas" del
  documento y `src/components`.

## 4. Mapa de piezas reutilizables

| Necesitas | Está en | Guía |
|---|---|---|
| Errores tipados y mensaje seguro | `core/errors` | — |
| Reportar errores | `core/logger` (`reportError`, `registerErrorSink`); los de los navegadores llegan solos a Ajustes → Errores | `features/diagnostics/README.md` |
| Un id nuevo en el cliente | `utils/newId` (nunca `crypto.randomUUID()`: no existe en el teléfono por `http://192.168…`) | — |
| Responder desde `app/api` | `core/http/server` (`route`, `ok`, `parseJson`) | `app/api/ledger/_lib/handler.ts` |
| Llamar a la API propia | `core/http/client` (`http.get/post/put`) — solo desde `repositories/` | `features/ledger/repositories/ledger.api.ts` |
| Sesión en un Route Handler | `core/auth/server` (`requireUser`) | `app/api/auth/*` |
| MongoDB | `core/db/mongo` (`mongoDb`, `inTransaction`) | `features/ledger/repositories/ledger.mongo.ts` |
| Pantalla nueva | `components/shell` (`Page`, `PageHeader`, `SegmentedControl`, `StatTile`, `OverflowMenu`) + `ui/card` | `features/ledger/components/overview` |
| Variables de entorno | `core/env` (`publicEnv`; `serverEnv()` en `core/env/server`, se valida al primer uso) | `.env.example` |
| Toasts y alertas notch | `core/toast`, `core/alert` | `core/toast/README.md` |
| Thunks y estado de carga | `store/utils`, `store/loadingSelectors` | `features/ledger` |
| Registrar o ver el detalle de un movimiento desde cualquier pantalla | `useLedgerActions()` (`openRecord`, `openMovement`) de `features/ledger/components/shared/ledgerActions` | `features/ledger/README.md` |

## 5. Convenciones

- Textos de UI, comentarios y documentación **en español**; código (nombres) en inglés.
- Alias `@/` para imports entre carpetas; rutas relativas dentro de un mismo feature.
- Si el archivo no tiene JSX, es `.ts`. Una carpeta se crea cuando hay algo real que meterle.
- Specs de tareas grandes en `.ia/tasks/`; reglas que se aprendan, a `.ia/context/`.
- Antes de un PR: checklist al final de `.ia/context/arquitectura-en-capas.md`.
