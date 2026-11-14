# Errores de los dispositivos

Para saber qué pasa en un teléfono que falla, viéndolo desde otro que sí sirve
(Ajustes → Errores de los dispositivos).

```
navegador ──capture──▶ outbox (localStorage) ──flush──▶ POST /api/diagnostics/errors ──▶ Mongo client_errors
                                                             GET  (Ajustes)  ◀──────────────┘
```

## Qué se captura (`components/ErrorReporter.tsx`, montado una vez en `Providers`)

| Tipo | De dónde |
|---|---|
| `error` | Todo lo que pasa por `reportError` y vale la pena (`shouldCapture`): bugs (no `AppError`) y fallas 5xx. No los casos ya explicados al usuario (validación, sesión vencida, sin red) |
| `render` | `app/error.tsx` (una pantalla tronó al dibujarse) |
| `unhandled` / `rejection` | `window.onerror` y `unhandledrejection`, menos el ruido del navegador (`ResizeObserver loop…`) |
| `crash` | La pestaña murió mientras se veía (abajo) |

Cada reporte lleva la ruta, el navegador, la ventana (`390×664 @3`) y si había
red. Los iguales (mismo tipo, lugar, mensaje y ruta) dentro de 10 min se suman
(`×N`). Textos recortados (`LIMITS`); la outbox guarda máximo 40.

## Cierres de golpe

Cuando iOS se queda sin memoria mata la pestaña y Safari la recarga con
"Ocurrió un problema varias veces". Ningún JavaScript corre en ese momento, así
que se detecta después:

- Mientras la pestaña se ve, late cada 10 s en `ahorroxa.page-alive` (una marca
  por pestaña; su id vive en `sessionStorage`).
- Ocultarse (`visibilitychange`) o cerrarse normal (`pagehide`) borra la marca.
- Al abrir, si sigue la marca de esta pestaña → `crash` con la ruta y la ventana
  de entonces. Si Safari no conservó el id, la marca de otra pestaña que no late
  hace 30 s también cuenta (no justo al despertar de una suspensión).

## Subida

`errorOutbox.flush()` al abrir, al volver a la app, al recuperar la red, 2 s
después de cada error y cada minuto. Solo con sesión (no en `/login`). Si falla,
lo pendiente se queda para la siguiente; nada aquí lanza ni llama a
`reportError` (no puede generar otro reporte). El servidor guarda por `_id`
(reenviar no duplica), firma con el usuario y Mongo borra a los 90 días
(índice TTL en `expiresAt`).

## Probar

Ajustes → "Mandar uno de prueba" desde el teléfono y "Actualizar" desde otro.
