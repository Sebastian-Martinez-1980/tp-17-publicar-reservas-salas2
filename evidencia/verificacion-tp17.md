# Evidencia de publicación — TP 17

Generada: 2026-12-24T12:16:48.689Z
Entrada verificada: `app.js` (raíz) · `buildCommand`: `npm test`

## Versión publicada (datos de Vercel pendientes de completar)

- URL HTTPS de producción: [completar con el dominio HTTPS de Production]
- Fecha del despliegue: [completar con la fecha del despliegue]
- Commit: [completar con el hash corto del commit desplegado]

## Consulta

| Ruta | HTTP | Resultado |
| --- | --- | --- |
| `/reservas` | 200 | Listado HTML con los mismos IDs que la API. |
| `/api/reservas/consulta` | 200 | `total: 5`, `pagina: 1`. |

## Integración (clima en modo local)

| Ruta | HTTP | Valores |
| --- | --- | --- |
| `/clima` | 200 | `2.4 °C`, `11.9 km/h`, ejemplo local. |
| `/api/clima` | 200 | `temperatura: 2.4`, `vientoKmh: 11.9`, `fuente: "ejemplo-local"`. |

Coincidencia web/API: **true**. Recursos `/css/estilos.css`: `200`; `/estado`: `200`.

## Recorrido sobre la misma reserva publicada

Reserva ficticia: **Ana Alba** (ana.alba@example.com), Sala Norte, 2026-12-28, Mañana, 2 personas, ID `6b2d0d2c7a6e1770bfee4b44`.

| Paso | Resultado |
| --- | --- |
| Alta web (`POST /reservas` con `_csrf`) | HTTP `302` → `/reservas`; estado `Pendiente` (BD: `Pendiente`). |
| `GET /api/auth/csrf` + cookie en Postman | HTTP `200`, cookie `reservas.sid`. |
| `POST /api/auth/login` con `X-CSRF-Token` | HTTP `200`. |
| `GET /api/auth/csrf` (token renovado) | Cambió respecto del inicial: **true**. |
| `PATCH /api/reservas/6b2d0d2c7a6e1770bfee4b44` con `{"estado":"confirmada"}` | HTTP `200`; respuesta API: `estado: "Confirmada"`. |
| Recarga web `GET /reservas/6b2d0d2c7a6e1770bfee4b44` | Estado visible: **Confirmada**. |

Registro web de la cuenta ficticia: HTTP `409` (`201` si se creó en esta ejecución; `409` si ya existía y se reutilizó, renovando su clave efímera sin exponerla).

## Permisos con otra cuenta y resultado sin cambios

Otra cuenta ficticia: `bruno.baza@example.com` intentó `PATCH` a `{"estado":"rechazada"}` sobre la misma reserva.

- Respuesta: HTTP **403** — `Solo la cuenta creadora puede realizar esta acción.`.
- Estado posterior en la API y en BD: **Confirmada** / **Confirmada**.
- Propietario conservado: **true**; sin cambios: **true**.

Los datos completos (sanitizados) están en `evidencia/verificacion-tp17.json`.
La evidencia de `evidencia/matriz-entrega.md` corresponde a TP 16 y no reemplaza a esta.
