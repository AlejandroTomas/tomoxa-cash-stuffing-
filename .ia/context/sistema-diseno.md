# El sistema de diseño

**Es la especificación, no inspiración.** Describe lo que la app ya tiene (los
colores de marca se cambian en los tokens, no componente por componente; la
marca a color vive en `app/icon.svg` y `AhorroxaMark`).

## Fundamento

- **shadcn/ui**, estilo `new-york`, base `slate`, `cssVariables: true`, iconos
  `lucide`. Config en `components.json`. Primitivas en `src/components/ui/`.
- **Tailwind v4** vía `@tailwindcss/postcss`. No hay `tailwind.config.js`: el
  tema se declara en CSS, en `src/styles/globals.css` (`@theme inline`).
- **Radix** debajo de cada primitiva. Un componente nuevo se arma con las
  primitivas de `ui/`, no con otra librería de UI.
- **Tema oscuro por clase** (`.dark`, `next-themes`), no por `prefers-color-scheme`.
- **`cn()`** de `@/lib/utils` para combinar clases.
- Agregar una primitiva: `pnpm dlx shadcn@latest add <componente>`.

## Tokens de color

En oklch, con dos juegos (`:root` y `.dark`). **Se usan por nombre, nunca por valor.**

| Grupo | Tokens | Para qué |
|---|---|---|
| Superficie | `background`, `card`, `popover` | Fondo de página, tarjeta, flotante |
| Texto | `foreground`, `muted-foreground`, `*-foreground` | Principal y secundario |
| Acento | `primary`, `secondary`, `accent`, `muted` | Acciones y realces. `primary` es **amarillo eléctrico**: de fondo (botón principal, FAB, selección, barra de avance sobre tinta) con `primary-foreground` (azul marino) encima. Nunca como texto sobre blanco: no se lee. En una cifra, el acento va con la utilidad `marca` (ver Tipografía) |
| Enlace | `link` | Texto de enlace, barras de avance y realces finos (índigo eléctrico). En lugar de `text-primary` |
| Marca | `bg-gradient-brand` (`--gradient-brand`) | Degradado arcoíris (índigo → violeta → rosa → naranja → amarillo): cinta fija que cruza toda la ventana en diagonal detrás de menú, barra y contenido (`BrandRibbon` en `AppShell`, con leve paralaje al desplazarse; menú y barra son vidrio translúcido para que se vea), marca activa del menú, nombre del usuario. Igual en ambos temas |
| Tinta | `ink-card`, `ink-card-foreground`, `ink-card-muted`, `ink-card-warning`, `ink-card-success` | La tarjeta oscura de la cifra principal de Mi semana (azul marino en los dos temas): ahí la cifra va en `text-primary` |
| Marcatextos | `marker` | El amarillo detrás de una cifra en claro (`marca`); en oscuro es transparente |
| Estado | `destructive`, `success`, `warning`, `info` (+ `*-foreground`) | Error y riesgo; éxito; aviso; información. Fondo suave: `bg-success/15` |
| Trazo | `border`, `input`, `ring` | Bordes, campos, foco |
| Nav | `sidebar`, `sidebar-*` | El menú lateral |
| Datos | `chart-1` … `chart-5` | Series de gráficas |

**Estilo (como Stripe):** superficies blancas, tinta azul marino, bordes finos
`border` y sombra corta azulada (`shadow-card`). El color vivo se reserva para lo
que importa: el amarillo de la acción principal, el índigo de los enlaces, el
arcoíris de la marca y los colores de los sobres (`features/ledger/domain/palette.ts`:
degradados con su tinta, `gradientFor`/`inkFor`; son datos, iguales en ambos temas).

**Regla dura:** un color fijo (`bg-white`, `text-gray-500`, `bg-red-500`) se ve
bien en claro y se rompe en oscuro. Excepciones válidas, y solo éstas:

1. Superficie translúcida sobre un fondo de color propio (`bg-white/20` en una
   tarjeta con degradado).
2. **Paleta propia intencional, igual en ambos temas:** el notch de toasts y
   alertas (`core/toast/tokens.ts`) y `NetworkBanner` se leen como avisos del sistema.
3. Color funcional (el fondo blanco de un QR que se escanea).
4. Velo detrás de un modal (`bg-black/50`), igual que en las primitivas de `ui/`.

Para revisar: `grep -rnE "(bg|text|border|ring|from|to|via)-(white|black|gray|slate|neutral|red|green|blue|orange|indigo|purple|pink)" src --include="*.tsx"`
(fuera de `ui/`) solo debe dar velos y `NetworkBanner`.

## Estructura de la ventana (tomada de la app de 209, con el estilo de Stripe)

- **Capas:** fondo cálido (`background`) → menú lateral tintado (`sidebar`, con blur)
  → tarjetas blancas sin borde (`bg-card shadow-card`) → flotantes (`shadow-float`).
- **Rellenos, no bordes:** buscador, campos de filtro, chips y riel segmentado usan
  `bg-fill` (hover `bg-fill-strong`, seleccionado `bg-fill-selected`). Divisores con
  `divide-divider` / `border-divider`. El único control con borde es el secundario (`outline`).
- **Menú lateral:** grupos en mayúsculas (`text-[0.6875rem] tracking-[0.04em]`); la
  entrada activa lleva relleno y un indicador de 2 px en `primary`, siempre.
- **Barra superior** de 52 px: buscador "Buscar o ejecutar… ⌘K" (abre la paleta),
  avisos, "Hola, Nombre" (nombre en `primary`) y avatar.
- **Paleta ⌘K** (`components/shell/CommandPalette`): único lugar de los accesos directos.
- **Página:** `Page` + `PageHeader` (migas o "← regreso", título 26 px semibold con
  sus acciones en la misma fila, pestañas con `SegmentedControl` debajo). **Una sola
  acción primaria por vista**; lo demás secundario, texto o "⋯" (`OverflowMenu`).
- **Contenido:** grid de `Card` (2/3 + 1/3 en escritorio). Métricas con `StatTile`;
  tarjetas con tono dentro de una card: `rounded-xl bg-background p-3`.
- **Celular (primero, como app nativa):** arriba la marca, buscar, avisos y usuario;
  abajo la **barra de pestañas** (`BottomNav`): Semana · Historial · **[+]** · Dinero · Más.
  El `+` es el botón principal (registrar gasto), redondo y amarillo, en un **hueco
  curvo** de la barra (utilidad `bottom-bar-shape`: máscara con un semicírculo de 34 px
  y hombros de 10 px; filo y sombra con `elevation-bar`, que siguen la curva). Pestaña
  activa al estilo Material 3: píldora amarilla detrás del ícono. "Más" abre una hoja
  con el resto de las secciones. La barra se esconde mientras se escribe en la página.
  Por eso en el teléfono no se repite "Registrar gasto" en el encabezado. Las tablas
  pasan a listas. Escala táctil con `pointer-coarse:`.
- **Efectos caros solo en computadora (`lg:`).** `blur-*`, `backdrop-blur-*` y
  `mix-blend-*` en capas grandes, fijas o repetidas (cada tarjeta de una lista) se comen
  la memoria de la GPU: Safari en un iPhone de 4 GB cierra la pestaña al desplazarse
  ("Ocurrió un problema varias veces"). En teléfono: la barra superior sólida
  (`bg-card`, igual que `themeColor` en `app/layout.tsx` para la barra de estado del iPhone) y bordes suaves con `mask-image` en vez de `blur`. Así están la cinta
  (`BrandRibbon`), la barra superior y las tarjetas de sobres.

## Radios

Un solo origen: `--radius: 0.625rem` (10px). `rounded-sm` 6 · `rounded-md` 8 ·
`rounded-lg` 10 · `rounded-xl` 14 · `rounded-2xl` 18. **Nunca `rounded-[18px]`.**

## Tipografía

- Fuente: **Geist** (sans y mono), cargada con `next/font` en `app/layout.tsx`.
- **Cifras: Big Shoulders 900 condensada** (`--font-display`, también en
  `app/layout.tsx`), como en las apps de 209 y aurora-timer. Montos, totales y
  conteos que se leen de un vistazo. Utilidades `cifra` + tamaño (`cifra-sm`
  renglones, `cifra` tiles, `cifra-lg` la cifra de una tarjeta, `cifra-xl` la
  principal de la pantalla, **una por pantalla**) y `cifra-unidad` para el `$` y
  los centavos. Componentes: `components/figures/Amount` (`Amount` y
  `AmountPanel`, concepto ↔ cifra con línea antes del total). Nunca en títulos,
  navegación ni texto corrido.
- **El acento en una cifra** (`tone="marca"` / utilidad `marca`): en claro,
  marcatextos amarillo detrás de la tinta; en oscuro, la cifra en amarillo. Rojo
  (`danger`) solo para lo que falta o te pasaste; ámbar (`warning`) para lo que
  pide atención. Lo que está bien no se pinta.
- Título de página: `text-xl font-bold text-foreground`. Subtítulo: `text-sm text-muted-foreground`.
- Jerarquía secundaria: baja a `muted-foreground` o al peso; no inventes grises.
- **`tabular-nums`** en números que deben alinearse en columna (tablas, montos
  apilados, horas). Un número grande y suelto (un saldo, por ejemplo) va con
  cifras proporcionales: `tabular-nums` lo hace ver separado.

## Piezas ya construidas: úsalas, no las reinventes

| Necesidad | Usa |
|---|---|
| Aviso breve | `toast` de `@/core/toast` |
| Error o resultado que hay que leer y cerrar | `alertService` de `@/core/alert` |
| Confirmación | `showDialog()` de `utils/dialogService` |
| Diálogo que en móvil es hoja inferior | `components/ui/responsive-dialog` (`Credenza*`) |
| Ventana, menú, paleta ⌘K | `components/shell/AppShell` (la arma `features/workspace`) |
| Un movimiento en una lista (concepto grande, en qué · con qué, cifra y quién) | `features/ledger/components/shared/MovementRow` (`onSelect` abre `MovementDetailsSheet`; listas largas agrupadas por día con `groupByDay` y `dayHeading`). En el teléfono no hay botones por renglón: cancelar va en el detalle |
| Barra de pestañas del teléfono (hueco + botón) | `components/shell/BottomNav` (pestañas en `MOBILE_TABS` de `features/workspace/components/navigation.ts`; nombre corto con `shortLabel`) |
| Encabezado de página | `components/shell/Page` (`Page`, `PageHeader`) |
| Pestañas / opciones cortas | `components/shell/SegmentedControl` |
| Métrica (KPI) | `components/shell/StatTile` (su valor ya va en `cifra`) |
| Monto resaltado / desglose | `components/figures/Amount` (`Amount`, `AmountPanel`) |
| Opciones de un toque (con qué pagaste, categoría) | `features/ledger/components/shared/ChoiceTiles` (`ChoiceTiles`, `Pills`) |
| Menú "⋯" | `components/shell/OverflowMenu` |
| Estado vacío | `components/shell/EmptyState` |
| Gráfica | `components/ui/chart` (shadcn + recharts), ver `ledger/components/reports/MonthlyChart` |


## Accesibilidad mínima

- Botones de solo icono con `aria-label`.
- Campos con `<Label htmlFor>`; error del campo con `aria-invalid` y `aria-describedby`.
- No quitar el anillo de foco (`focus-visible:ring`).
- Respetar `prefers-reduced-motion` en animaciones propias.
