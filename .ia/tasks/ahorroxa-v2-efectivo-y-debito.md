# Ahorroxa 2 — efectivo y débito, categorías con tope

**Estado:** implementado y en `main` (2026-12-06).
Probado con `pnpm verify` (139 tests), `pnpm build` y en el navegador contra una
copia local del libro de producción (migración: saldos y deuda idénticos).
Falta: revisarlo en el teléfono y publicar (al abrir la app en producción se migra
el libro una vez; la copia vieja queda en `v1_*`).

## Por qué

El modelo de sobres (cada peso pertenece a un sobre, Σ sobres = débito + efectivo)
no sabe en qué cuenta está el dinero de cada sobre. Pagar con tarjeta "desde
Transporte" bajaba el sobre aunque el efectivo seguía en la mano, y "Disponible"
mezclaba lo que hay en cada cuenta con lo que no tiene destino. El usuario se
confunde al contar. Se rehace alrededor de **las cuentas**, no de los sobres.

## El modelo nuevo

**Tres cosas separadas:**

| Entidad | Qué es | Ejemplo |
|---|---|---|
| **Cuenta** | Dónde está el dinero. `cash` (efectivo), `debit` (débito), `credit` (tarjeta: deuda) | Efectivo, BBVA débito, Nu crédito |
| **Categoría** | En qué se gastó. Opcionalmente un **tope** por semana/quincena/mes. Es solo una métrica: no guarda dinero | Transporte (tope $1,000/sem), Comida, Despensa, Salidas |
| **Apartado** | Dinero guardado dentro de una cuenta que no está libre. Puede tener una parte en efectivo y otra en débito | Ahorros: $1,000 efectivo + $2,000 débito |

**Reglas:**

1. Efectivo y débito son mundos separados. Pasar dinero de uno a otro es un
   movimiento explícito (retiro del cajero, depósito).
2. Un gasto lleva **categoría** y **con qué se pagó** (efectivo, débito o
   tarjeta). La categoría nunca mueve dinero.
3. Cada tarjeta tiene "se paga con [cuenta de débito]". **Lo que debes en
   tarjetas se reserva solo en ese débito**, calculado (sin movimientos de reserva):
   `para pagar tarjetas = deuda exigible` (las mensualidades MSI futuras no cuentan todavía).
4. **Libre** en cada cuenta = saldo − apartados en esa cuenta − (en débito) lo
   reservado para tarjetas. Si queda negativo: "Tu débito no cubre tus tarjetas por $X".
5. El tope es un aviso: "Te pasaste $300 en Transporte". Nunca bloquea.
6. El efectivo y el débito nunca quedan negativos; la deuda nunca baja de cero.
7. Los movimientos no se editan ni se borran: se cancelan con su inverso (como hoy).

**Movimientos:**

| Tipo | Efecto |
|---|---|
| `income` | + cuenta (efectivo o débito) |
| `expense` efectivo/débito | − cuenta; cuenta en la categoría |
| `expense` tarjeta | + deuda (la reserva en débito sale sola); cuenta en la categoría |
| `expense` tarjeta a meses | + deuda completa; se reserva cada mensualidad al cortar |
| `expense` desde un apartado (opcional) | − cuenta − apartado ("el doctor lo pagué con Ahorros") |
| `transfer` | − cuenta A + cuenta B (retiro, depósito, entre débitos) |
| `cardPayment` | − efectivo/débito − deuda |
| `stash` | + o − apartado dentro de una cuenta (apartar / sacar) |
| `reversal` | cancela otro |

**La semana de Transporte (caso del usuario):** tope $1,000. Lun–mié $150 en
efectivo, jueves $400 de gasolina con tarjeta → Transporte: **gastado $550 de
$1,000** (efectivo $150 · tarjeta $400). El efectivo solo bajó $150. El débito
libre bajó $400 porque quedaron reservados para la tarjeta. No hay que "regresar"
nada el sábado.

## Pantallas

- **Inicio (la semana):** cifras grandes: libre en efectivo, libre en débito,
  gastado esta semana contra el tope total. Categorías con barra de tope. Avisos:
  débito que no cubre tarjetas, pagos por vencer, programados por confirmar.
- **Registrar (hoja inferior, el flujo de todos los días):** monto grande →
  ¿con qué pagaste? (chips: Efectivo · Débito · cada tarjeta) → categoría (chips)
  → concepto opcional, fecha hoy. Tres toques. También ingreso, transferencia,
  pagar tarjeta y apartar desde la misma hoja.
- **Dinero:** cada cuenta con su desglose (libre, apartados, para tarjetas) que
  coincide con lo que se cuenta en la cartera o se ve en el banco. Tarjetas:
  deuda, corte, fecha límite, estado de cuenta, MSI.
- **Movimientos:** lista por semana, filtros por categoría y forma de pago, importar CSV.
- **Categorías:** crear/editar, tope por periodo, color e ícono.
- **Programados**, **Reportes** (por semana y por mes: categoría × forma de
  pago, gastos hormiga, quién registró), **Ajustes** (semana de domingo a sábado
  por defecto, respaldo, errores).

Se quitan: el organizador 3D (Three.js/GSAP) y la idea de "Disponible" como sobre. El arcoíris de fondo se queda.

## Diseño

- **Cifras en Big Shoulders 900 condensada** (como test-209 y aurora-timer):
  utilidad `cifra` + componentes `Amount` (cifra con unidad chica: `$` y
  centavos) y `AmountPanel` (concepto ↔ cifra, línea antes de un total).
  Texto base: Geist (se queda). Big Shoulders nunca en títulos ni texto corrido.
- **El amarillo de la marca** como acento (elegido por el usuario), usado poco:
  botón principal (uno por vista), controles encendidos, la cifra principal de la
  pantalla (marcatextos en claro, amarillo en oscuro). Rojo solo para lo negativo o
  lo que se pasó; ámbar para avisos.
- Hojas inferiores con el arreglo del teclado de aurora-timer (**hecho**:
  `components/ui/drawer.tsx`, `repositionInputs={false}` + `useKeyboardInset`).

## Migración desde producción

Sin pérdida de dinero: los saldos de las cuentas y la deuda dependen solo de
ingresos, gastos, transferencias y pagos de tarjeta, que se conservan tal cual.

- Cuentas → igual; cada tarjeta recibe `payFromAccountId` = primer débito.
- Sobres normales → **categorías** (mismo nombre, color y meta → tope).
- Gastos → con su categoría (el sobre de donde salieron). Los de Disponible o
  de una reserva quedan "Sin categoría".
- Asignaciones entre sobres y reservas de tarjeta → se descartan (ya son calculadas).
- Los apartados de antes no se pueden saber por cuenta: se crean de nuevo (un paso).
- Automática al abrir la app (una vez). Antes de reemplazar, copia el libro de
  sobres a `v1_accounts`, `v1_envelopes`, `v1_movements` y `v1_meta`.

## Fases (un commit por fase, `pnpm verify` y `pnpm build` en cada una)

1. **Dominio nuevo** (`features/ledger/domain`): tipos, efectos, saldos
   (cuentas, deuda, apartados, libre, reservado para tarjetas), validación,
   topes por periodo, semana, MSI, estado de cuenta. Tests, incluido el caso de la
   gasolina e invariantes.
2. **Servidor**: repositorio Mongo, servicio, API, esquemas Zod, respaldo v2.
3. **Diseño base**: fuente, acento, `Amount`/`AmountPanel`, limpiar el arcoíris,
   actualizar `.ia/context/sistema-diseno.md`.
4. **Registrar** (hoja inferior) e **Inicio**.
5. **Dinero**, **Movimientos**, **Categorías**.
6. **Programados**, **Reportes**, **Importar CSV**, **Ajustes**.
7. Quitar el organizador 3D y el código viejo; README del libro y `AGENTS.md`.
8. **Migración** (script + prueba con un respaldo de producción).

## Criterios de aceptación

- El caso de la gasolina se ve como arriba y el efectivo de la app = el de la mano.
- En cada cuenta: libre + apartados (+ para tarjetas) = saldo. Probado.
- Un gasto se registra en el teléfono en ≤ 3 toques después del monto, sin que el teclado se atore.
- Cada pantalla tiene una cifra principal en Big Shoulders con el acento; nada más compite con ella.
