#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");

// El TP 17 exige comparar /clima y /api/clima en modo local.
process.env.CLIMA_MODO = "local";

const {
  conectarBaseDatos,
  desconectarBaseDatos,
} = require("../src/config/base-datos");
const { Usuario } = require("../src/modelos/usuario");
const { Reserva } = require("../src/modelos/reserva");
const entrada = require("../app");

const RAIZ = path.join(__dirname, "..");
const DIRECTORIO_EVIDENCIA = path.join(RAIZ, "evidencia");
const EMAIL_A = "ana.alba@example.com";
const EMAIL_B = "bruno.baza@example.com";
const DATOS_RESERVA = {
  estudiante: "Ana Alba",
  email: EMAIL_A,
  fecha: "2026-12-28",
  sala: "Sala Norte",
  turno: "Mañana",
  personas: 2,
};

function crearCliente(baseUrl) {
  let cookie = "";
  async function pedir(ruta, opciones = {}) {
    const cabeceras = { ...(opciones.headers ?? {}) };
    if (cookie) cabeceras.cookie = cookie;
    const respuesta = await fetch(`${baseUrl}${ruta}`, {
      ...opciones,
      headers: cabeceras,
      redirect: "manual",
    });
    const setCookie = respuesta.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const texto = await respuesta.text();
    let cuerpo;
    try {
      cuerpo = JSON.parse(texto);
    } catch {
      cuerpo = texto;
    }
    return {
      estado: respuesta.status,
      cuerpo,
      ubicacion: respuesta.headers.get("location"),
    };
  }
  return {
    pedir,
    nombreCookie: () => cookie.split("=")[0],
  };
}

function csrfDeHtml(html) {
  const coincidencia = html.match(/name="_csrf" value="([a-f0-9]{64})"/);
  if (!coincidencia) throw new Error("No se encontró _csrf en el HTML.");
  return coincidencia[1];
}

function estadoEnHtml(html) {
  return html.match(/Estado:<\/strong> ([^<]+)/)?.[1] ?? null;
}

function registrar(etiqueta, datos) {
  console.log(`[TP17] ${etiqueta}: ${JSON.stringify(datos)}`);
}

async function prepararCuentaFicticia(email) {
  const clave = crypto.randomBytes(18).toString("hex");
  const claveHash = await bcrypt.hash(clave, 12);
  const usuario = await Usuario.findOneAndUpdate(
    { email },
    { $set: { claveHash } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return { usuario, clave };
}

async function main() {
  await conectarBaseDatos();
  await Usuario.init();

  // Datos ficticios y claves efímeras: nunca se guardan ni se exportan.
  const cuentaA = await prepararCuentaFicticia(EMAIL_A);
  const cuentaB = await prepararCuentaFicticia(EMAIL_B);
  await Reserva.deleteMany({ email: EMAIL_A });

  const servidor = entrada.listen(0);
  await new Promise((resolver) => servidor.once("listening", resolver));
  const baseUrl = `http://127.0.0.1:${servidor.address().port}`;

  try {
    const anonimo = crearCliente(baseUrl);
    const webReservas = await anonimo.pedir("/reservas");
    const apiConsulta = await anonimo.pedir("/api/reservas/consulta");
    const webClima = await anonimo.pedir("/clima");
    const apiClima = await anonimo.pedir("/api/clima");
    const css = await anonimo.pedir("/css/estilos.css");
    const estadoServicio = await anonimo.pedir("/estado");

    const consultaInicial = {
      http: apiConsulta.estado,
      total: apiConsulta.cuerpo.total,
      pagina: apiConsulta.cuerpo.pagina,
    };
    const clima = {
      webHttp: webClima.estado,
      apiHttp: apiClima.estado,
      valores: {
        temperatura: apiClima.cuerpo.temperatura,
        vientoKmh: apiClima.cuerpo.vientoKmh,
        momentoUtc: apiClima.cuerpo.momentoUtc,
        localidad: apiClima.cuerpo.localidad,
        fuente: apiClima.cuerpo.fuente,
      },
      coincideWebYApi:
        webClima.cuerpo.includes(
          `Temperatura: ${apiClima.cuerpo.temperatura} °C`,
        ) &&
        webClima.cuerpo.includes(`Viento: ${apiClima.cuerpo.vientoKmh} km/h`) &&
        webClima.cuerpo.includes("Ejemplo local con datos ficticios."),
    };
    registrar("entrada app.js", {
      tipo: typeof entrada,
      puerto: servidor.address().port,
    });
    registrar("GET /reservas", {
      http: webReservas.estado,
      coincideConApi: webReservas.cuerpo.includes(
        apiConsulta.cuerpo.datos?.[0]?.id,
      ),
    });
    registrar("GET /api/reservas/consulta", consultaInicial);
    registrar("GET /clima y /api/clima", clima);
    registrar("GET /css/estilos.css y /estado", {
      cssHttp: css.estado,
      estadoHttp: estadoServicio.estado,
    });

    const web = crearCliente(baseUrl);
    const registroWeb = await web.pedir("/auth/registro", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        _csrf: csrfDeHtml((await web.pedir("/auth/registro")).cuerpo),
        email: EMAIL_A,
        clave: cuentaA.clave,
      }).toString(),
    });
    const loginWeb = await web.pedir("/auth/login", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        _csrf: csrfDeHtml((await web.pedir("/auth/login")).cuerpo),
        email: EMAIL_A,
        clave: cuentaA.clave,
      }).toString(),
    });
    const altaWeb = await web.pedir("/reservas", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        _csrf: csrfDeHtml((await web.pedir("/reservas/nueva")).cuerpo),
        estudiante: DATOS_RESERVA.estudiante,
        email: DATOS_RESERVA.email,
        fecha: DATOS_RESERVA.fecha,
        sala: DATOS_RESERVA.sala,
        turno: DATOS_RESERVA.turno,
        personas: String(DATOS_RESERVA.personas),
        estado: "Pendiente",
      }).toString(),
    });
    const creada = await Reserva.findOne({ email: EMAIL_A }).lean();
    const id = creada._id.toString();
    const detalleInicial = await web.pedir(`/reservas/${id}`);
    const alta = {
      registroHttp: registroWeb.estado,
      loginWebHttp: loginWeb.estado,
      altaHttp: altaWeb.estado,
      redirect: altaWeb.ubicacion,
      id,
      estadoWeb: estadoEnHtml(detalleInicial.cuerpo),
      estadoBd: creada.estado,
    };
    registrar("alta web con estado Pendiente", alta);

    const postman = crearCliente(baseUrl);
    const csrfInicial = await postman.pedir("/api/auth/csrf");
    const loginApi = await postman.pedir("/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-CSRF-Token": csrfInicial.cuerpo.csrfToken,
      },
      body: JSON.stringify({ email: EMAIL_A, clave: cuentaA.clave }),
    });
    const csrfRenovado = await postman.pedir("/api/auth/csrf");
    const sesionPostman = {
      csrfInicialHttp: csrfInicial.estado,
      cookie: postman.nombreCookie(),
      loginHttp: loginApi.estado,
      tokenRenovado:
        csrfRenovado.cuerpo.csrfToken !== csrfInicial.cuerpo.csrfToken,
    };
    registrar("CSRF, cookie y login en Postman", sesionPostman);

    const patch = await postman.pedir(`/api/reservas/${id}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "X-CSRF-Token": csrfRenovado.cuerpo.csrfToken,
      },
      body: JSON.stringify({ estado: "confirmada" }),
    });
    const recarga = await postman.pedir(`/reservas/${id}`);
    const escritura = {
      patchHttp: patch.estado,
      respuestaApi: patch.cuerpo,
      estadoWebAlRecargar: estadoEnHtml(recarga.cuerpo),
    };
    registrar("PATCH a confirmada y recarga web", escritura);

    const otra = crearCliente(baseUrl);
    await otra.pedir("/auth/registro", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        _csrf: csrfDeHtml((await otra.pedir("/auth/registro")).cuerpo),
        email: EMAIL_B,
        clave: cuentaB.clave,
      }).toString(),
    });
    const csrfOtraInicial = (await otra.pedir("/api/auth/csrf")).cuerpo
      .csrfToken;
    const loginOtra = await otra.pedir("/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-CSRF-Token": csrfOtraInicial,
      },
      body: JSON.stringify({ email: EMAIL_B, clave: cuentaB.clave }),
    });
    const csrfOtraRenovado = (await otra.pedir("/api/auth/csrf")).cuerpo
      .csrfToken;
    const intentoAjeno = await otra.pedir(`/api/reservas/${id}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "X-CSRF-Token": csrfOtraRenovado,
      },
      body: JSON.stringify({ estado: "rechazada" }),
    });
    const despuesIntento = await anonimo.pedir(`/api/reservas/${id}`);
    const documentoFinal = await Reserva.findById(id).lean();
    const permisos = {
      otraCuenta: loginOtra.cuerpo.usuario.email,
      patchHttp: intentoAjeno.estado,
      error: intentoAjeno.cuerpo.error,
      estadoPosteriorApi: despuesIntento.cuerpo.estado,
      estadoPosteriorBd: documentoFinal.estado,
      propietarioConservado:
        documentoFinal.propietario.toString() === loginApi.cuerpo.usuario.id,
      sinCambios:
        despuesIntento.cuerpo.estado === "Confirmada" &&
        documentoFinal.estado === "Confirmada",
    };
    registrar("comprobación con otra cuenta", permisos);

    const consultaFinal = await anonimo.pedir("/api/reservas/consulta");
    const listadoFinal = await anonimo.pedir("/reservas");
    registrar("consulta final", {
      apiHttp: consultaFinal.estado,
      total: consultaFinal.cuerpo.total,
      webHttp: listadoFinal.estado,
      reservaPublicada: consultaFinal.cuerpo.datos.find(
        (reserva) => reserva.id === id,
      ),
    });

    const ahora = new Date().toISOString();
    const evidencia = {
      titulo: "Evidencia de publicación — TP 17",
      generado: ahora,
      entrada: "app.js (raíz)",
      buildCommand: "npm test",
      despliegueVercel: {
        urlHttps: "[completar con el dominio HTTPS de Production]",
        fecha: "[completar con la fecha del despliegue]",
        commit: "[completar con el hash corto del commit desplegado]",
        verificado: false,
      },
      convencion:
        "Datos ficticios. No se exportan credenciales, cookies, tokens ni la URI de Atlas.",
      consulta: {
        web: { ruta: "/reservas", http: webReservas.estado },
        api: { ruta: "/api/reservas/consulta", ...consultaInicial },
      },
      clima: { rutas: ["/clima", "/api/clima"], ...clima },
      recursos: { cssHttp: css.estado, estadoHttp: estadoServicio.estado },
      recorrido: {
        reserva: {
          id,
          estudiante: DATOS_RESERVA.estudiante,
          email: DATOS_RESERVA.email,
          sala: DATOS_RESERVA.sala,
          fecha: DATOS_RESERVA.fecha,
          turno: DATOS_RESERVA.turno,
          personas: DATOS_RESERVA.personas,
        },
        altaWeb: alta,
        sesionPostman,
        escritura,
        permisos,
        estadoFinal: consultaFinal.cuerpo.datos.find(
          (reserva) => reserva.id === id,
        )?.estado,
      },
    };

    fs.mkdirSync(DIRECTORIO_EVIDENCIA, { recursive: true });
    fs.writeFileSync(
      path.join(DIRECTORIO_EVIDENCIA, "verificacion-tp17.json"),
      `${JSON.stringify(evidencia, null, 2)}\n`,
    );

    const markdown = `# Evidencia de publicación — TP 17

Generada: ${ahora}
Entrada verificada: \`app.js\` (raíz) · \`buildCommand\`: \`npm test\`

## Versión publicada (datos de Vercel pendientes de completar)

- URL HTTPS de producción: ${evidencia.despliegueVercel.urlHttps}
- Fecha del despliegue: ${evidencia.despliegueVercel.fecha}
- Commit: ${evidencia.despliegueVercel.commit}

## Consulta

| Ruta | HTTP | Resultado |
| --- | --- | --- |
| \`/reservas\` | ${webReservas.estado} | Listado HTML con los mismos IDs que la API. |
| \`/api/reservas/consulta\` | ${apiConsulta.estado} | \`total: ${consultaInicial.total}\`, \`pagina: ${consultaInicial.pagina}\`. |

## Integración (clima en modo local)

| Ruta | HTTP | Valores |
| --- | --- | --- |
| \`/clima\` | ${webClima.estado} | \`${clima.valores.temperatura} °C\`, \`${clima.valores.vientoKmh} km/h\`, ejemplo local. |
| \`/api/clima\` | ${apiClima.estado} | \`temperatura: ${clima.valores.temperatura}\`, \`vientoKmh: ${clima.valores.vientoKmh}\`, \`fuente: "${clima.valores.fuente}"\`. |

Coincidencia web/API: **${clima.coincideWebYApi}**. Recursos \`/css/estilos.css\`: \`${css.estado}\`; \`/estado\`: \`${estadoServicio.estado}\`.

## Recorrido sobre la misma reserva publicada

Reserva ficticia: **${DATOS_RESERVA.estudiante}** (${DATOS_RESERVA.email}), ${DATOS_RESERVA.sala}, ${DATOS_RESERVA.fecha}, ${DATOS_RESERVA.turno}, ${DATOS_RESERVA.personas} personas, ID \`${id}\`.

| Paso | Resultado |
| --- | --- |
| Alta web (\`POST /reservas\` con \`_csrf\`) | HTTP \`${alta.altaHttp}\` → \`${alta.redirect}\`; estado \`${alta.estadoWeb}\` (BD: \`${alta.estadoBd}\`). |
| \`GET /api/auth/csrf\` + cookie en Postman | HTTP \`${sesionPostman.csrfInicialHttp}\`, cookie \`${sesionPostman.cookie}\`. |
| \`POST /api/auth/login\` con \`X-CSRF-Token\` | HTTP \`${sesionPostman.loginHttp}\`. |
| \`GET /api/auth/csrf\` (token renovado) | Cambió respecto del inicial: **${sesionPostman.tokenRenovado}**. |
| \`PATCH /api/reservas/${id}\` con \`{"estado":"confirmada"}\` | HTTP \`${escritura.patchHttp}\`; respuesta API: \`estado: "${escritura.respuestaApi.estado}"\`. |
| Recarga web \`GET /reservas/${id}\` | Estado visible: **${escritura.estadoWebAlRecargar}**. |

Registro web de la cuenta ficticia: HTTP \`${alta.registroHttp}\` (\`201\` si se creó en esta ejecución; \`409\` si ya existía y se reutilizó, renovando su clave efímera sin exponerla).

## Permisos con otra cuenta y resultado sin cambios

Otra cuenta ficticia: \`${permisos.otraCuenta}\` intentó \`PATCH\` a \`{"estado":"rechazada"}\` sobre la misma reserva.

- Respuesta: HTTP **${permisos.patchHttp}** — \`${permisos.error}\`.
- Estado posterior en la API y en BD: **${permisos.estadoPosteriorApi}** / **${permisos.estadoPosteriorBd}**.
- Propietario conservado: **${permisos.propietarioConservado}**; sin cambios: **${permisos.sinCambios}**.

Los datos completos (sanitizados) están en \`evidencia/verificacion-tp17.json\`.
La evidencia de \`evidencia/matriz-entrega.md\` corresponde a TP 16 y no reemplaza a esta.
`;
    fs.writeFileSync(
      path.join(DIRECTORIO_EVIDENCIA, "verificacion-tp17.md"),
      markdown,
    );
    registrar("archivos generados", [
      "evidencia/verificacion-tp17.md",
      "evidencia/verificacion-tp17.json",
    ]);
  } finally {
    await new Promise((resolver) => servidor.close(resolver));
    await desconectarBaseDatos();
  }
}

main().catch(async (error) => {
  console.error("[TP17] Falló:", error.message);
  try {
    await desconectarBaseDatos();
  } catch {
    // La conexión pudo no haberse establecido.
  }
  process.exitCode = 1;
});
