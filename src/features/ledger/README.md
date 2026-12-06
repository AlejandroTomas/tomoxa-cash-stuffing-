# ledger — libro de dinero (compartido, en línea)

Tres cosas separadas (`domain/types.ts`):

| Entidad | Qué es |
|---|---|
| **Cuenta** | Dónde está el dinero: `cash` (efectivo), `debit` (débito) o la deuda: `credit` (tarjeta). Cada tarjeta dice con qué débito se paga (`card.payFromAccountId`) |
| **Categoría** | En qué se gastó, con un **tope** opcional por semana, quincena o mes. Es solo una métrica: no guarda dinero, no bloquea |
| **Apartado** | Dinero guardado que no es para gastar (Ahorros). Tiene una parte en cada cuenta: `balances.stashes[apartado][cuenta]` |

Los saldos **nunca se guardan**: se calculan con `computeBalances`. El libro es
**uno solo, compartido** por los usuarios de `AUTH_USERS` y vive en MongoDB (base
`MONGODB_DB`). Cada movimiento nuevo lleva `createdBy`.

## Dónde corre cada cosa

```
componente → thunk → ledgerRemoteService → ledger.api (HTTP) → app/api/ledger/** → createLedgerService (reglas) → ledger.mongo → MongoDB
```

- Las **reglas** (`services/ledger.service.ts`) corren en el **servidor** contra lo
  guardado. Las escrituras van en fila (`serialized`). Abrir el libro también,
  porque ahí se migra un libro de sobres.
- El cliente (`services/ledgerRemote.service.ts`) solo orquesta.
- Los tests del servicio usan `createMemoryLedgerRepository` (la interfaz
  `LedgerRepository` es una).
- **Sincronización:** el espacio de trabajo vuelve a leer el libro cada 30 s, al
  volver a la app y al recuperar red (`refreshLedger`).

| Colección (Mongo) | Contenido |
|---|---|
| `accounts`, `categories`, `stashes`, `movements` | Un documento por registro; `_id` = `id` del dominio |
| `meta` | `settings`, `startedAt` y `schema` (= 2) |
| `v1_*` | Copia del libro de sobres al migrarlo (para volver atrás; no se lee) |

## Modelo de dinero

Montos enteros en centavos, siempre positivos. Un movimiento no se edita ni se
borra: se cancela con su inverso (`reversal`).

| Tipo | Efecto |
|---|---|
| `income` | + efectivo o débito |
| `expense` con efectivo/débito | − cuenta (con `stashId`: − ese apartado en esa cuenta) |
| `expense` con tarjeta | + deuda. **El efectivo no se toca**; lo debido se reserva solo en su débito |
| `expense` a meses (`installments`) | + deuda completa; en el débito solo se reserva lo ya cobrado en un corte |
| `transfer` | − cuenta A + cuenta B (retiro del cajero, depósito, entre débitos) |
| `cardPayment` | − efectivo/débito − deuda |
| `setAside` / `release` | + / − un apartado dentro de una cuenta |
| `adjustment` (`direction`: `up`/`down`) | ± saldo de efectivo/débito o ± deuda de una tarjeta. **No es gasto ni ingreso**: no cuenta en topes, resúmenes ni reportes |

**Cada cuenta se desglosa** (`accountPositions`), y siempre
`libre + apartado + para tarjetas = saldo` (probado en cada paso del ejemplo):

- `para tarjetas` (`cardReserves`) = la deuda de las tarjetas que se pagan con
  ese débito, menos las mensualidades a meses que aún no se cobran.
- `libre` negativo = no alcanza (se avisa: "Débito no cubre tus tarjetas").

**Reglas** (`validation.ts`): el efectivo y el débito nunca quedan en negativo,
la deuda nunca baja de cero, un apartado tampoco. Apartar solo de lo libre. Con
tarjeta no se gasta "de un apartado". Gastar lo que estaba reservado para la
tarjeta sí se puede (el dinero es físico): se avisa. Cada tipo admite solo sus campos.

**Topes** (`budget.ts`): `budgetStatuses` suma lo gastado en la categoría en su
periodo con cualquier forma de pago (`byMethod`: efectivo, débito, tarjeta). Una
compra a meses cuenta completa el día de la compra. `periodSummary` da el
resumen de la semana (o quincena, o mes): gastado, ingresos, por forma de pago,
por categoría y la suma de topes. La semana empieza en domingo (`weekStartsOn: 0`)
o lunes; la quincena va del 1 al 15 y del 16 a fin de mes.

**Estado de cuenta** (`cardStatement`): lo comprado hasta el último corte menos lo
pagado hasta hoy. Fecha límite la de ese corte. Se avisa con
`PAYMENT_REMINDER_DAYS` (5) días.

**Cuadrar** (`reconcile.ts`, pantalla `/dinero/cuadrar`): regresa lo apartado a
libre (`release`, opcional) y, por cada cuenta contada, un `adjustment` por la
diferencia entre lo real y lo que dice la app (en una tarjeta, contra la deuda).
Todo junto o nada (`service.reconcile`); el historial no se toca y cada ajuste se
cancela como cualquier movimiento. Si los apartados se quedan, no se puede contar
menos de lo apartado en esa cuenta. Al cuadrar se quita el aviso de la migración.

**Pago dividido** (`splitId`): varios `expense` (uno por cuenta) con la misma
categoría; se guardan y se cancelan juntos.

**Pagos programados** (`settings.scheduled`): categoría + cuenta. No se registran
solos: `confirmSchedule` registra y avanza; `skipSchedule` solo avanza.

**Importar estado de cuenta** (`statementImport`): CSV del banco leído en el
dispositivo, duplicados marcados, categoría propuesta por el concepto. Al
servidor solo llegan los renglones elegidos (`recordMany`, todo o nada).

## Migración del libro de sobres (versión 1)

`domain/legacy.ts` (`migrateLegacy`) pasa el libro de sobres a este modelo **sin
perder dinero**: los saldos de las cuentas y la deuda salen solo de ingresos,
gastos, retiros/depósitos y pagos de tarjeta, que se conservan tal cual. Los
sobres normales pasan a categorías (mismo id, nombre, color y meta → tope); los
gastos de Disponible o de una reserva van a "Otros"; los repartos entre sobres
(y sus cancelaciones) se descartan. Lo que tenía cada sobre queda en
`settings.migrationNotice` para que Mi semana proponga volver a apartarlo.

Se migra: al abrir un libro guardado sin `schema` (una vez, la copia vieja queda
en `v1_*`), al importar un respaldo `aurora-ledger` v1 y al subir el libro que
quedó en el navegador (`legacyLocal.ts`, solo lectura).

```
domain/       types · balances (saldos, posiciones, reservas de tarjetas) · validation · budget (topes, periodos) ·
              cards (resumen, estado de cuenta, ajustes) · installments (MSI) · statement (cortes) ·
              accounts · categories (categorías y apartados) · movementForm · details · alerts · reminders ·
              schedules · subscriptions · reports · statementImport · exportCsv · palette · money · reconcile (cuadrar) ·
              impact (qué cambió un movimiento: saldos antes → después → hoy y su tope) ·
              schemas (Zod) · backup (v2 + v1 migrado) · legacy (libro de sobres) · seed
repositories/ ledger.repository (interfaz + memoria) · ledger.mongo (servidor) · ledger.api (HTTP) · legacyLocal (Dexie, solo lectura)
services/     ledger.service (reglas) · ledger.server (por usuario, en fila) · ledgerRemote.service (cliente)
components/   RecordMovementDialog (hoja: monto → con qué → en qué) · shared/MovementDetailsSheet (detalle y cancelar) · overview (Mi semana) · money (Dinero) ·
              categories · movements · schedules · reports · settings · shared (ChoiceTiles, visuals, MovementRow…)
```

## Cambiar el esquema

En Mongo no hay migraciones automáticas salvo la de sobres: un campo nuevo es
opcional al leer (`normalizeSettings` completa los ajustes) o se migra con un
script. Si cambia la forma guardada, sube `SCHEMA_VERSION` en `ledger.mongo.ts`
y agrega la migración en `open()`.
