# ledger — libro de movimientos (compartido, en línea)

Cuentas (dónde está el dinero), sobres (para qué está apartado) y movimientos
inmutables. Los saldos **nunca se guardan**: se calculan con `computeBalances`.
El libro es **uno solo, compartido** por los usuarios de `AUTH_USERS` y vive en
MongoDB (base `MONGODB_DB`, por defecto `ahorroxa`). Cada movimiento nuevo lleva
`createdBy` (quién lo registró). Los sobres no se borran: se archivan.

## Dónde corre cada cosa

```
componente → thunk → ledgerRemoteService → ledger.api (HTTP) → app/api/ledger/** → createLedgerService (reglas) → ledger.mongo → MongoDB
```

- Las **reglas** (`services/ledger.service.ts`) corren en el **servidor**: valida
  contra lo guardado, no contra lo que cree la pantalla. Se arma por petición con
  el usuario de la sesión (`services/ledger.server.ts`); las escrituras van en fila
  (`serialized`) para que dos usuarios a la vez no validen contra datos viejos.
- El cliente (`services/ledgerRemote.service.ts`) solo orquesta.
- El mismo `createLedgerService` se prueba con el repositorio de IndexedDB
  (`ledger.repository.ts`, `fake-indexeddb`): la interfaz `LedgerRepository` es una.
- **Sincronización:** el espacio de trabajo vuelve a leer el libro cada 30 s, al
  volver a la app y al recuperar red (`refreshLedger`, silencioso). Una recarga que
  empezó antes de una escritura no la pisa (`writes`/`refreshBase` en el slice).
- **Versión sin servidor:** si en el navegador quedó un libro en IndexedDB
  (`aurora-ledger`), el diálogo de inicio ofrece subirlo (`uploadLocalLedger`). Si el libro en línea ya empezó, el mismo botón está en Ajustes → Respaldo (reemplaza el libro en línea, con confirmación).

| Colección (Mongo) | Contenido |
|---|---|
| `accounts`, `envelopes`, `movements` | Un documento por registro; `_id` = `id` del dominio |
| `meta` | `{ _id: "settings", value }` y `{ _id: "startedAt", value }` |

## Modelo de dinero

Montos enteros en centavos, siempre positivos. Un movimiento no se edita ni se
borra: se cancela con su inverso (`reversal`).

| Tipo | Cuentas | Sobres |
|---|---|---|
| `income` | + débito o efectivo | + sobre (por defecto Disponible) |
| `expense` con débito/efectivo | − cuenta | − sobre del gasto |
| `expense` con crédito | + deuda de la tarjeta | − sobre del gasto · + sobre de reserva (monto completo) |
| `assignment` (mover) | — | − origen · + destino |
| `accountTransfer` (depósito/retiro) | − cuenta A · + cuenta B | — |
| `expense` a meses (`installments`) | + deuda de la tarjeta (completa) | — (el sobre paga cada mensualidad al apartarla) |
| `assignment` con `installmentOf` | — | − sobre de la compra · + reserva de la tarjeta (una mensualidad) |
| `cardPayment` | − débito/efectivo · − deuda | − sobre de reserva |

Apartar en el sobre Tarjeta no mueve dinero físico: si la reserva está en efectivo
y la tarjeta se paga desde débito, hace falta un depósito (`accountTransfer`).
Ajustes por defecto: nómina el viernes a débito, efectivo el lunes, una tarjeta con
corte el 15 y pago 20 días después (fechas reales: el corte 31 cae el 30 en meses
cortos), semana de lunes a domingo, MXN.

**Estado de cuenta** (`cardStatement`): lo que hay que pagar para no generar
intereses es lo comprado hasta el último corte menos lo pagado hasta hoy (los
cancelados no cuentan). La fecha límite es la de ese corte, no la del periodo en
curso. Se avisa en la nav cuando faltan `PAYMENT_REMINDER_DAYS` (5) días o menos.

**Cuentas** (`accounts`): varias de débito, efectivo y tarjetas. Cada tarjeta nueva
crea su propio sobre de reserva (con el nombre de la tarjeta); se archiva junto con
ella y solo si no hay deuda ni reserva. En la carpeta la reserva se ve como una
tarjeta en el tarjetero (ver `organizer-3d/README.md`). No hay límite de sobres.

**Pago dividido** (`splitId`): un gasto pagado con varias formas son varios `expense`
(uno por cuenta) con el mismo `splitId`; se guardan juntos y se cancelan juntos.

**Meses sin intereses** (`installments`): la compra sube la deuda completa pero no
toca el sobre. Cada corte cobra una mensualidad (la 1.ª en el corte del periodo de
la compra); el estado de cuenta solo suma las cortadas. Cada mes el usuario aparta
la mensualidad (`assignment` del sobre a la reserva con `installmentOf`). Lo que
todavía no toca apartar no cuenta como deuda sin respaldo. Avisos: `reminders`
(pagos y mensualidades) → `core/notify` (notificación al abrir la app o mientras
está abierta; para avisar con la app cerrada haría falta Web Push con servidor).

**Pagos programados** (`schedules`, en `settings.scheduled`): renta, servicios y
suscripciones con frecuencia (semanal… anual), sobre, cuenta, próxima fecha y días
de aviso. **No se registran solos:** al llegar la fecha aparecen "por confirmar";
`confirmSchedule` registra el gasto (con el monto real si es variable) y avanza la
fecha; `skipSchedule` solo la avanza. Un sobre o cuenta que usa un pago programado
no se archiva. `subscriptions.detectRecurring` propone programar gastos que se
repiten a intervalos regulares.

**Reportes** (`reports`): ingresos/gastos por mes, gasto por sobre y contra el mes
anterior, por día (calendario), gastos hormiga (≤ $150) y por quien registró. Una
compra a meses cuenta completa el día de la compra.

**Importar estado de cuenta** (`statementImport`): lee el CSV del banco en el
dispositivo (separador, encabezado, fechas y montos de varios formatos), marca los
duplicados (mismo monto y cuenta a ±3 días) y propone el sobre por el concepto.
Al servidor solo llegan los renglones elegidos (`recordMany`: todos o ninguno, en
orden de fecha). En una tarjeta solo se importan compras. **Exportar:** `exportCsv`.

**Lo que te queda = el saldo del sobre.** Es la única cifra de "cuánto puedo
gastar", como el efectivo dentro de un sobre de verdad. `envelopePeriodSummary`
la explica por periodo (semana, quincena o mes): venías con + apartaste − pasaste
a otros sobres − gastaste − pagaste tarjeta = te queda. Los cancelados no cuentan
en ningún lado, así que siempre cuadra con el saldo (hay prueba con los datos de
ejemplo). La semana empieza según `weekStartsOn`; la quincena va del 1 al 15 y del
16 a fin de mes.

**Meta** (`budget`, en la interfaz "meta de apartado"): un sobre puede tener un
monto por semana, quincena o mes (`envelope.budget`, opcional). `budgetStatus`
suma los gastos del sobre en el periodo (con tarjeta también cuentan). Falta
apartar = meta − gastado − saldo: lo que sobró antes cuenta. `budgetGoal` lo dice
en una frase ("Te faltan $X por apartar", "Meta semanal cubierta", "Gastaste $X
más que tu meta"). Nunca se muestra como un segundo "te queda". No bloquea gastos.

**Colores** (`palette`): paleta viva con degradado y tinta por color. Los colores
de la paleta anterior se traducen al leer el libro (`normalizeEnvelopes` en
`load` y en el respaldo), así que los datos viejos se ven con la nueva.

```
domain/        schemas (Zod de API y respaldo) · schedules · subscriptions · reports · statementImport · exportCsv · alerts ·
               types · balances (saldos, deuda sin respaldo) · validation (reglas) ·
               envelopes (crear/editar/archivar) · budget (meta por periodo) · envelopePeriod (la cuenta del periodo) · palette (colores) · statement (cortes) · seed (datos de ejemplo) ·
               cards (resumen por tarjeta, ajustes, ingresos del día) · money (montos ↔ texto) ·
               accounts (crear/editar/archivar cuentas) · installments (meses sin intereses) ·
               details (de dónde salió y a dónde fue) · reminders (avisos de pago) ·
               movementForm (formulario de registro → movimiento) · backup (respaldo JSON validado)
errors/        LedgerRuleError (ValidationError con code y campo)
repositories/  ledger.repository (interfaz + IndexedDB) · ledger.mongo (servidor) · ledger.api (HTTP) · ledgerDatabase (Dexie)
services/      ledger.server (servicio por usuario, en fila) · ledgerRemote.service (cliente) ·
               ledger.service (reglas): open (detecta la 1.ª vez), start (de cero o con ejemplo), load,
               record, recordSplit, cancel (un pago dividido completo), saveEnvelope, archiveEnvelope,
               saveSettings, saveAccount, archiveAccount, recordMany, confirmSchedule, skipSchedule,
               exportBackup, importBackup
actions/       thunks "ledger/…" (privados; se importan desde ledgerSlice)
ledgerSlice.ts · selector.ts   estado y saldos memorizados (selectLedgerHealth, selectCardSummaries, selectBudgets)
components/    RecordMovementDialog (gasto —dividido o a meses—, ingreso, pago de tarjeta, depósito/retiro) ·
               AccountsSettings · PaymentReminders (avisos de tarjeta, MSI y programados) ·
               shared/ (ledgerActions: registrar/mover desde cualquier pantalla · StartDialog · MovementRow) ·
               overview/ · movements/ (lista e importar) · accounts/ · schedules/ · reports/ · settings/ — una carpeta por página
```

## Reglas que conviene recordar

- Compra con tarjeta: gasto del sobre + deuda; el monto se reserva completo en el
  sobre de la tarjeta. Pagar la tarjeta **no** es un gasto (consume la reserva).
- Una compra **nueva** con tarjeta no puede salir de la reserva de una tarjeta
  (`checkNewMovement`, `RESERVE_AS_CATEGORY`): entraría y saldría de la misma
  reserva y la deuda quedaría sin respaldo. El formulario ni la ofrece. Lo que ya
  está en el libro o en un respaldo solo pasa por `checkMovement`, así que los
  respaldos viejos se siguen importando.
- La reserva no se muestra como sobre de gasto: "Apartado antes · + Compras con la
  tarjeta · + Apartaste a mano · − Pagaste = Apartado para pagar", con la deuda y lo
  que esté sin respaldo; su acción principal es pagar la tarjeta.
- Un gasto puede dejar un sobre en negativo (sobregirado); las cuentas de débito y
  efectivo nunca, y la deuda nunca baja de cero.
- Invariante (probado en cada paso): `Σ sobres = Σ débito + efectivo`.
- Corregir = cancelar (`reversal`); un movimiento se cancela una sola vez.
- `Disponible` y la reserva de una tarjeta no se archivan; solo se archivan sobres vacíos.
- Importar un respaldo reemplaza todo, y solo si el archivo completo es válido: cada
  movimiento se vuelve a aplicar en orden con `checkMovement`. Nunca se importa a medias.
- La primera vez (libro compartido vacío) se elige entre comenzar de cero, explorar el ejemplo, subir lo de este navegador o cargar un respaldo. De cero se
  guardan solo los destinos internos `Disponible` y `Tarjeta`, sin movimientos,
  presupuestos ni ingresos recurrentes. El organizador muestra `Disponible` y la
  tarjeta (en la carpeta, en su tarjetero); se pueden crear sobres propios.
- Ajustes → Respaldo permite reiniciar el libro de cero o volver al ejemplo. Ambas
  opciones reemplazan el libro compartido **para todos**.
- Sin libro empezado no se guardan ajustes ni se confirman pagos (`NOT_STARTED`).

## Cambiar el esquema

En Mongo no hay migraciones automáticas: un campo nuevo es opcional al leer
(`normalizeSettings` completa los ajustes viejos) o se migra con un script.
La base IndexedDB (`ledgerDatabase.ts`) ya solo se lee; si hiciera falta tocarla,
agrega un `this.version(n + 1)` y nunca edites una versión publicada.
