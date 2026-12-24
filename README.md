# Reservas de Salas

Aplicación web para gestionar reservas de salas de estudio. Permite registrar usuarios, iniciar sesión y crear, consultar, editar y eliminar reservas. Incluye vistas con EJS, API JSON, persistencia en MongoDB y una sección de consulta de clima.

## Versión publicada (TP 17)

| Dato                    | Valor                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| URL HTTPS de producción | `https://<TU-PROYECTO>.vercel.app` _(completar con el dominio de Production asignado por Vercel)_ |
| Fecha del despliegue    | `<FECHA_DEL_DEPLOY_EN_VERCEL>`                                                                    |
| Commit desplegado       | `<HASH_CORTO_DEL_COMMIT>`                                                                         |
| Build command           | `npm test` (definido en `vercel.json` en la raíz)                                                 |
| Variables de Production | `MONGODB_URI`, `SESSION_SECRET`, `CLIMA_MODO=local`, `NODE_ENV=production`                        |

> **Estado de la verificación:** la entrada `app.js`, las pruebas `npm test`, `npm run check`, las cuatro rutas solicitadas y el recorrido completo de alta → CSRF/cookie → login → token renovado → PATCH → recarga web → permisos se ejecutaron localmente contra la misma base de Atlas (`reservas_salas_u16`) y sus resultados están documentados más abajo. La publicación en Vercel, la URL HTTPS definitiva, la fecha y el hash del commit deben completarse con los valores reales una vez realizado el deploy desde la cuenta de Vercel; no se registran datos inventados ni credenciales.

## Funcionalidades

- **Autenticación**: registro, inicio/cierre de sesión y manejo de sesión con cookie.
- **Reservas (web)**: listado, detalle, creación, edición, cambio de estado y eliminación.
- **Reservas (API)**: endpoints JSON para listar, consultar, obtener, crear, reemplazar, actualizar y eliminar reservas.
- **Control de acceso**: las operaciones de creación/modificación/eliminación requieren sesión iniciada y pertenencia de la cuenta creadora; se verifica CSRF en cada escritura.
- **Seguridad**: Helmet, protección CSRF en formularios y API, límite de intentos de ingreso y cookies de sesión `httpOnly`.
- **Clima**: página y endpoint que muestran el clima actual (modo local con datos de ejemplo o consulta externa a Open-Meteo).
- **Estado del servicio**: endpoint de salud en `/estado`.

## Tecnologías

- Node.js (>= 20.19.0)
- Express 5
- EJS + `express-ejs-layouts`
- MongoDB + Mongoose
- `express-session` + `connect-mongo` (sesiones en MongoDB)
- `bcryptjs`, `helmet`, `express-rate-limit`, `morgan`
- `node:test` (pruebas), ESLint y Prettier (desarrollo)

## Requisitos

- Node.js 20.19 o superior
- Una base de datos MongoDB (local o MongoDB Atlas)
- npm

## Configuración

1. Instalar dependencias con lockfile:

   ```bash
   npm ci
   ```

2. Crear un archivo `.env` a partir de `.env.example` y completar los valores con datos propios (sin publicarlos):

   ```env
   PORT=3000
   NODE_ENV=development
   MONGODB_URI=mongodb+srv://USUARIO:CLAVE@HOST/NOMBRE_BASE?retryWrites=true&w=majority
   SESSION_SECRET=REEMPLAZAR_POR_SECRETO_ALEATORIO_DE_32_CARACTERES_O_MAS
   CLIMA_MODO=local
   ```

   Los valores de arriba son **solo marcadores de posición**: no incluyas la URI real de Atlas, contraseñas, cookies ni tokens en el repositorio ni en el README. `.env` está excluido por `.gitignore`.

### Variables de entorno

| Variable         | Descripción                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`           | Puerto HTTP donde se ejecuta la app (por defecto `3000`; Vercel lo gestiona automáticamente).                                                                 |
| `NODE_ENV`       | Entorno de ejecución (`development` o `production`). En `production` la cookie de sesión se marca `Secure` y se activa HSTS.                                  |
| `MONGODB_URI`    | URI de conexión a MongoDB (`mongodb://` o `mongodb+srv://`). Debe apuntar a la base de práctica y no contener marcadores `USUARIO`/`CONTRASENA`/`TU_CLUSTER`. |
| `SESSION_SECRET` | Secreto aleatorio para firmar sesiones (mínimo 32 caracteres). Mantener estable entre despliegues para no invalidar cookies.                                  |
| `CLIMA_MODO`     | `local` usa datos ficticios de ejemplo (recomendado para el despliegue); `externo` consulta Open-Meteo.                                                       |

### Variables en Vercel (Production)

En _Project Settings → Environment Variables → Production_ cargar los mismos nombres con valores privados: `MONGODB_URI` (la URI privada del TP 16), `SESSION_SECRET`, `CLIMA_MODO=local` y `NODE_ENV=production`. En el proyecto de Atlas, habilitar el acceso desde las IP dinámicas de Vercel Hobby (regla `0.0.0.0/0` solo en un proyecto de práctica con datos ficticios, coordinando con quien administra el clúster).

## Ejecución y entrada de despliegue

```bash
npm start                 # arranque local con src/index.js (carga .env si existe)
npm test                  # pruebas de clima con node:test (buildCommand de Vercel)
node --env-file=.env -e "require('./app').listen(3000)"   # prueba local de la entrada de Vercel
```

- **`app.js` en la raíz** exporta una app Express y reutiliza exactamente la misma inicialización que `src/index.js`: `conectarBaseDatos()`, `Usuario.init()`, `crearServicioReservasMongo()` y `crearApp()` de `src/crear-app.js`. Registra el motor EJS y `trust proxy = 1` para reconocer HTTPS detrás de Vercel. Si la conexión falla, responde `503` (JSON para `/api/*`, texto para el resto) y reintenta en la siguiente visita.
- **`vercel.json` en la raíz** declara `"framework": "express"` y `"buildCommand": "npm test"`, que coincide con el script `test` real de `package.json`. Las vistas están en `views/` y los estáticos en `public/`, ambos junto a `package.json`.

### Resultado de la prueba local de la entrada `app.js`

Ejecutada en esta carpeta con `npm test`, `npm run check` y levantando `require('./app')` en un puerto efímero contra Atlas:

| Comprobación                           | Resultado                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm test`                             | **2 tests, 2 pass, 0 fail** (`tests/clima.test.js`, campo `vientoKmh` corregido).                    |
| `npm run check` (Prettier + ESLint)    | Sin errores (`app.js`, `vercel.json`, `src/`, `views/`, `tests/`, `package.json`, `README.md`).      |
| `typeof require('./app')`              | `function` (Express); sirvió solicitudes en `http://127.0.0.1:<puerto>`.                             |
| `GET /reservas`                        | `200`, HTML con `<h1>Reservas</h1>` y los mismos IDs que la API.                                     |
| `GET /api/reservas/consulta`           | `200`, JSON `{ datos, pagina, limite, total, paginas }` con `total: 5` antes del alta y `6` después. |
| `GET /clima` y `GET /api/clima`        | `200` en ambos; valores coincidentes (`2.4`, `11.9 km/h`, fuente `ejemplo-local`).                   |
| `GET /css/estilos.css` y `GET /estado` | `200` en ambos (`{"estado":"activo","servicio":"reservas-salas"}`).                                  |

## Scripts disponibles

| Comando                     | Descripción                                                                 |
| --------------------------- | --------------------------------------------------------------------------- |
| `npm start`                 | Inicia la aplicación (carga `.env` si existe).                              |
| `npm run start:local`       | Inicia la aplicación en modo local.                                         |
| `npm test`                  | Ejecuta las pruebas con `node --test` (usado por `buildCommand` en Vercel). |
| `npm run lint`              | Ejecuta ESLint sobre `app.js` y `src/`.                                     |
| `npm run format`            | Formatea código con Prettier.                                               |
| `npm run format:check`      | Verifica el formato sin modificar archivos.                                 |
| `npm run check`             | Ejecuta verificación de formato y lint.                                     |
| `npm run verificar:entrega` | Ejecuta el script de verificación de entrega (TP 16).                       |
| `npm run verificar:tp17`    | Repite el recorrido del TP 17 y regenera `evidencia/verificacion-tp17.*`.   |

## Rutas principales

### Web

- `GET /` — inicio.
- `GET /estado` — estado del servicio (JSON).
- `GET /clima` — clima actual (vista).
- `GET /auth/registro` / `POST /auth/registro` — registro de usuario (no inicia sesión).
- `GET /auth/login` / `POST /auth/login` — inicio de sesión.
- `POST /auth/salir` — cierre de sesión.
- `GET /reservas` — listado de reservas.
- `GET /reservas/nueva` / `POST /reservas` — crear reserva (siempre con estado `Pendiente`).
- `GET /reservas/:id` — detalle de reserva.
- `GET /reservas/:id/editar` / `POST /reservas/:id/editar` — editar reserva.
- `GET /reservas/:id/estado` / `POST /reservas/:id/estado` — cambiar estado.
- `GET /reservas/:id/eliminar` / `POST /reservas/:id/eliminar` — eliminar reserva.

### API

- `GET /api/clima` — clima actual en JSON.
- `GET /api/auth/csrf` — token CSRF de la sesión (64 caracteres hexadecimales).
- `GET /api/auth/sesion` — sesión actual.
- `POST /api/auth/registro` / `POST /api/auth/login` / `POST /api/auth/salir` — autenticación.
- `GET /api/reservas` — listar reservas (`sala`, `orden`).
- `GET /api/reservas/consulta` — consultar reservas con `q`, `sala`, `orden`, `limite`, `pagina`; devuelve `{ datos, pagina, limite, total, paginas }`. (`GET /api/reservas/consultar` se mantiene como alias de compatibilidad.)
- `GET /api/reservas/:id` — obtener una reserva.
- `POST /api/reservas` — crear reserva.
- `PUT /api/reservas/:id` — reemplazar reserva.
- `PATCH /api/reservas/:id` — actualizar `personas` y/o `estado` parcialmente; el estado acepta `Pendiente`, `Confirmada` o `Rechazada` sin distinguir mayúsculas y se normaliza a la forma canónica.
- `DELETE /api/reservas/:id` — eliminar reserva.

## Evidencia de verificación (TP 17)

Todas las comprobaciones siguientes se realizaron sobre **la misma reserva ficticia publicada**, ejecutando la entrada `app.js` de la raíz contra la base de Atlas de práctica, con `CLIMA_MODO=local`. No se incluyen cookies, tokens ni claves reales.

### Consulta: `/reservas` y `GET /api/reservas/consulta`

| Ruta                         | Resultado | Dato reconocible                                                                                                                                                                          |
| ---------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /reservas`              | `200`     | Título `Reservas` y tarjetas con los mismos IDs que la API.                                                                                                                               |
| `GET /api/reservas/consulta` | `200`     | `total: 5` antes del alta (`6` al final), `pagina: 1`; tras publicar aparece `Ana Alba`, `Sala Norte`, `2026-12-28`, `Mañana`, `2 personas`, `Confirmada`, ID `6b2d0d2c7a6e1770bfee4b44`. |

### Integración: `/clima` y `GET /api/clima` (modo local)

| Ruta             | Resultado | Valor coincidente y fuente                                                                                                                        |
| ---------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /clima`     | `200`     | `Temperatura: 2.4 °C`, `Viento: 11.9 km/h`, leyenda `Ejemplo local con datos ficticios.`                                                          |
| `GET /api/clima` | `200`     | `{"localidad":"San Fernando del Valle de Catamarca","momentoUtc":"2022-01-01T15:00","temperatura":2.4,"vientoKmh":11.9,"fuente":"ejemplo-local"}` |

La temperatura (`2.4`), el viento (`11.9 km/h`) y la fuente (`ejemplo-local`) coinciden en la página y en la API.

### Recorrido completo sobre la misma reserva publicada

Reserva ficticia: **Ana Alba**, `ana.alba@example.com`, **Sala Norte**, `2026-12-28`, turno **Mañana**, **2 personas**, ID `6b2d0d2c7a6e1770bfee4b44`.

| Paso | Cliente         | Solicitud                                                                                                                      | Resultado documentado                                                                                                                                                                                                                                             |
| ---- | --------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Navegador (web) | Registro de `ana.alba@example.com` y login web (`_csrf` del formulario + cookie `reservas.sid`)                                | Registro `201` (no inicia sesión); login `303` → `/reservas`.                                                                                                                                                                                                     |
| 2    | Navegador (web) | `GET /reservas/nueva` → `POST /reservas` con `_csrf` y `estado=Pendiente`                                                      | `302` → `/reservas`; se crea la reserva `6b2d0d2c7a6e1770bfee4b44` con **estado `Pendiente`** (confirmado en BD y en `GET /reservas/6b2d0d2c7a6e1770bfee4b44`: `Estado: Pendiente`).                                                                              |
| 3    | Postman         | `GET /api/auth/csrf`                                                                                                           | `200`; cookie `reservas.sid` guardada en el jar de Postman y `csrfToken` de 64 caracteres.                                                                                                                                                                        |
| 4    | Postman         | `POST /api/auth/login` con cookie + header `X-CSRF-Token` y JSON `{"email":"ana.alba@example.com","clave":"<CLAVE_FICTICIA>"}` | `200`, `{"usuario":{"id":"6b2d099debe8e832b7abe862","email":"ana.alba@example.com"}}`; la sesión se regenera y se actualiza la cookie.                                                                                                                            |
| 5    | Postman         | `GET /api/auth/csrf` (tras el login)                                                                                           | `200`; **token renovado**, distinto al del paso 3 (`tokenCambio: true`).                                                                                                                                                                                          |
| 6    | Postman         | `PATCH /api/reservas/6b2d0d2c7a6e1770bfee4b44` con `X-CSRF-Token` renovado y cuerpo `{"estado":"confirmada"}`                  | **`200`**; respuesta de la API: `{"id":"6b2d0d2c7a6e1770bfee4b44","propietario":"6b2d099debe8e832b7abe862","estudiante":"Ana Alba","email":"ana.alba@example.com","sala":"Sala Norte","fecha":"2026-12-28","turno":"Mañana","personas":2,"estado":"Confirmada"}`. |
| 7    | Navegador (web) | Recargar `GET /reservas/6b2d0d2c7a6e1770bfee4b44` con la misma cuenta                                                          | `200`; se visualiza **`Estado: Confirmada`**.                                                                                                                                                                                                                     |
| 8    | Postman         | `GET /api/reservas/consulta`                                                                                                   | `200`, `total: 6`; la misma reserva aparece con `estado: "Confirmada"`.                                                                                                                                                                                           |

### Comprobación con otra cuenta y resultado sin cambios

Con una segunda cuenta ficticia (`bruno.baza@example.com`, registrada e iniciada sesión con su propia cookie y `X-CSRF-Token` renovado) se envió `PATCH /api/reservas/6b2d0d2c7a6e1770bfee4b44` con `{"estado":"rechazada"}`:

| Verificación                                                     | Resultado                                                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Respuesta del PATCH ajeno                                        | **`403`**, `{"error":"Solo la cuenta creadora puede realizar esta acción."}`  |
| `GET /api/reservas/6b2d0d2c7a6e1770bfee4b44` después del intento | `estado: "Confirmada"` (**sin cambios**)                                      |
| Documento en MongoDB y recarga web                               | `estado: "Confirmada"`, `propietario` conservado (`6b2d099debe8e832b7abe862`) |

Los datos ficticios de este recorrido quedan en la base de práctica para permitir la comprobación; para eliminarlos, borrar las cuentas `ana.alba@example.com` y `bruno.baza@example.com` junto con la reserva de `ana.alba@example.com`.

> Nota sobre la evidencia: `evidencia/matriz-entrega.md` y `evidencia/exportacion-sanitizada.json` corresponden a la verificación de **TP 16** (edición web y rechazos CSRF/permisos). La evidencia específica de publicación del **TP 17** está en este README y se puede regenerar de forma sanitizada con `npm run verificar:tp17`, que escribe `evidencia/verificacion-tp17.md` y `evidencia/verificacion-tp17.json`.

## Cómo cerrar las advertencias de la corrección

| Advertencia                                                                           | Resolución en este proyecto                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No se verificó ejecución, compilación, conexión con Atlas ni disponibilidad de Vercel | **Ejecución/compilación:** `npm ci`, `npm test` (2/2), `npm run check` y `node --env-file=.env -e "require('./app').listen(3000)"` están verificados arriba. **Atlas:** `npm run verificar:tp17` ejecuta la entrada `app.js` contra `reservas_salas_u16`, lee y escribe la reserva ficticia y documenta los resultados. **Vercel:** es lo único que requiere publicar (pasos abajo); hasta entonces la URL, fecha y commit figuran como pendientes, sin datos inventados. |
| La evidencia incluida se titula y genera como TP 16                                   | `evidencia/matriz-entrega.md` y `evidencia/exportacion-sanitizada.json` quedan como evidencia histórica de TP 16. Para TP 17 se agregó `scripts/verificar-tp17.js` (`npm run verificar:tp17`), que genera `evidencia/verificacion-tp17.md` y `evidencia/verificacion-tp17.json`, titulados y enfocados en publicación, CSRF/cookie, PATCH y permisos.                                                                                                                     |
| Discrepancia `vientoKnh` vs. `vientoKmh` en las pruebas de clima                      | `src/servicios/clima.js`, `views/clima.ejs` y `GET /api/clima` usan `vientoKmh`; se corrigió el typo `vientoKnh` en `tests/clima.test.js`. `npm test` pasa 2/2 y `/clima` coincide con `/api/clima` (`11.9 km/h`, `fuente: "ejemplo-local"`).                                                                                                                                                                                                                             |

### Pasos finales para acreditar la disponibilidad de Vercel

1. Publicar el repositorio con `app.js`, `vercel.json`, `package-lock.json`, `views/`, `public/` y `.gitignore` (sin `.env`, credenciales ni tokens).
2. En Vercel Hobby: _Add New → Project → Import_; en _Root Directory_ elegir la carpeta donde conviven `package.json`, `app.js`, `views/` y `public/`; preset **Express** (`buildCommand: npm test`).
3. Cargar en **Production** las variables `MONGODB_URI`, `SESSION_SECRET`, `CLIMA_MODO=local` y `NODE_ENV=production` (valores privados, nunca en el repo).
4. En Atlas → _Network Access_, habilitar las IP dinámicas de Vercel Hobby (`0.0.0.0/0` únicamente en un proyecto de práctica con datos ficticios, con un usuario de permisos limitados).
5. Ejecutar _Deploy_ y confirmar en _Build Logs_ que `npm test` pasó (2/2) y que el estado es **Ready** para el commit desplegado.
6. Abrir `https://<TU-PROYECTO>.vercel.app/reservas`, `/api/reservas/consulta`, `/clima`, `/api/clima` y `/css/estilos.css` en una ventana privada y en Postman. Si la entrada responde `503`, revisar `MONGODB_URI` y _Network Access_; si falla la cookie en HTTPS, revisar `SESSION_SECRET`.
7. Repetir el recorrido de CSRF/cookie → login → token renovado → PATCH → recarga web → otra cuenta sobre el dominio HTTPS y completar la URL, la fecha y el commit reales en **Versión publicada** y en `evidencia/verificacion-tp17.*`.

## Estructura del proyecto

```text
.
├── app.js                 # Entrada exportada para Vercel (reutiliza src/crear-app.js)
├── vercel.json            # framework: express, buildCommand: npm test
├── datos/                 # Datos de apoyo (JSON)
├── evidencia/             # Evidencia sanitizada de TP 16 y verificación TP 17
├── public/                # Archivos estáticos (CSS, JS, imágenes)
├── scripts/               # Scripts utilitarios/verificación
├── src/
│   ├── config/            # Configuración (entorno, base de datos, sesión)
│   ├── controladores/     # Lógica de controladores
│   ├── middleware/        # Auth, CSRF, validaciones, errores, etc.
│   ├── modelos/           # Modelos Mongoose (Usuario, Reserva)
│   ├── rutas/             # Rutas web y API
│   ├── servicios/         # Lógica de negocio / acceso a datos / clima
│   ├── crear-app.js       # Composición de la app Express
│   └── index.js           # Punto de entrada local
├── tests/                 # Pruebas con node:test
├── views/                 # Vistas EJS (layouts, parciales, auth, reservas)
├── .env.example           # Ejemplo de variables de entorno
└── package.json
```

## Notas

- Las reservas almacenan un propietario (usuario autenticado) y validan campos como sala, turno, fecha, cantidad de personas y estado (`Pendiente`, `Confirmada`, `Rechazada`).
- La aplicación requiere una conexión válida a MongoDB para iniciar (las sesiones también se guardan en MongoDB). Si falla la conexión, la entrada `app.js` responde `503` y permite reintentar en la siguiente solicitud.
- Mantener en privado las credenciales, cookies, tokens y la URI real de Atlas. Compartir únicamente datos ficticios y resultados documentados.
