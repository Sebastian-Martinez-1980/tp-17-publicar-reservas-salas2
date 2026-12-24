# Evidencia de entrega — TP 16

Generada: 2026-12-23T12:47:32.158Z

## Entorno de ejemplo (`.env.example`)

```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://USUARIO:CLAVE@HOST/reservas_salas_u16?retryWrites=true&w=majority
SESSION_SECRET=CAMBIAR_POR_UN_SECRETO_ALEATORIO_DE_32_CARACTERES_O_MAS
CLIMA_MODO=local
```

## Cuentas (2)

| Alias | Email enmascarado | Reservas |
| --- | --- | --- |
| cuenta-a | e***@ejemplo.invalid | 2 |
| cuenta-b | e***@ejemplo.invalid | 2 |

## Reservas (4 — dos por cuenta)

| Alias | Cuenta | Sala | Fecha | Turno | Personas | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | cuenta-a | Sala Norte | 2026-12-21 | Mañana | 2 | Pendiente |
| R2 | cuenta-a | Sala Sur | 2026-12-22 | Tarde | 4 | Pendiente |
| R3 | cuenta-b | Sala Multimedia | 2026-12-23 | Noche | 1 | Pendiente |
| R4 | cuenta-b | Sala Norte | 2026-12-24 | Tarde | 6 | Pendiente |

## Corrección observable de la edición web

- Reserva R2: estado antes `Pendiente` → después `Confirmada`.
- Tipo del estado persistido: `string` (textual, no booleano).
- Propietario conservado: **true**.
- Respuesta HTTP: `303` → redirect `/reservas/R2`.
- La edición se revirtió (`303`) para dejar el dataset original.

## Operaciones descartables

| Operación | Resultado |
| --- | --- |
| Edición propia + reversión | `303` / `303` |
| Alta de reserva temporal (API) | `201` |
| Baja de reserva temporal (API) | `204` |
| Reservas finales | 4 |

## Rechazos y comprobación posterior

| Intento | Respuesta HTTP | Mensaje | ¿Modificó datos? |
| --- | --- | --- | --- |
| PUT sin `X-CSRF-Token` | `403` | La verificación del formulario venció o no es válida. Volvé a abrirlo. | No |
| PUT de cuenta-b sobre reserva de cuenta-a | `403` | Solo la cuenta creadora puede realizar esta acción. | No |

**Instantánea antes vs. después de los rechazos: idéntica ✅.**

Comparación por hash SHA-256 de la instantánea canónica (sin datos en claro):

- Antes: `f7012170789163e29a6a8c5b1b7d8e0b42af7ca01a267325e9c256c3ebed89cf`
- Después: `f7012170789163e29a6a8c5b1b7d8e0b42af7ca01a267325e9c256c3ebed89cf`

Los datos completos (sanitizados) están en `evidencia/exportacion-sanitizada.json`.
Para borrar las filas de prueba: `npm run verificar:entrega -- --limpiar`.
