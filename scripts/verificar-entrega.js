#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { Reserva } = require("../src/modelos/reserva");
const { Usuario } = require("../src/modelos/usuario");
const {
  conectarBaseDatos,
  desconectarBaseDatos,
} = require("../src/config/base-datos");
const {
  crearServicioReservasMongo,
} = require("../src/servicios/reservas-mongo");
const { crearApp } = require("../src/crear-app");

const MARCA = "ENTREGA-U16-";
const CLAVE = "ClaveEntregaU16-2026";
const CUENTAS = [
  { alias: "cuenta-a", email: "entrega-u16-a@ejemplo.invalid" },
  { alias: "cuenta-b", email: "entrega-u16-b@ejemplo.invalid" },
];
const RESERVAS = [
  {
    alias: "R1",
    cuenta: "cuenta-a",
    estudiante: `${MARCA}A1`,
    email: "entrega-u16-a1@ejemplo.invalid",
    sala: "Sala Norte",
    fecha: "2026-12-21",
    turno: "Mañana",
    personas: 2,
    estado: "Pendiente",
  },
  {
    alias: "R2",
    cuenta: "cuenta-a",
    estudiante: `${MARCA}A2`,
    email: "entrega-u16-a2@ejemplo.invalid",
    sala: "Sala Sur",
    fecha: "2026-12-22",
    turno: "Tarde",
    personas: 4,
    estado: "Pendiente",
  },
  {
    alias: "R3",
    cuenta: "cuenta-b",
    estudiante: `${MARCA}B1`,
    email: "entrega-u16-b1@ejemplo.invalid",
    sala: "Sala Multimedia",
    fecha: "2026-12-23",
    turno: "Noche",
    personas: 1,
    estado: "Pendiente",
  },
  {
    alias: "R4",
    cuenta: "cuenta-b",
    estudiante: `${MARCA}B2`,
    email: "entrega-u16-b2@ejemplo.invalid",
    sala: "Sala Norte",
    fecha: "2026-12-24",
    turno: "Tarde",
    personas: 6,
    estado: "Pendiente",
  },
];

function registrar(mensaje, valor) {
  console.log("[EVIDENCIA]", mensaje, valor === undefined ? "" : valor);
}

function enmascarar(email) {
  return email.replace(/^(.).*(@.*)$/, "$1***$2");
}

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
  return { pedir };
}

async function iniciarSesion(cliente, email) {
  const tokenInicial = await cliente.pedir("/api/auth/csrf");
  const acceso = await cliente.pedir("/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-CSRF-Token": tokenInicial.cuerpo.csrfToken,
    },
    body: JSON.stringify({ email, clave: CLAVE }),
  });
  if (acceso.estado !== 200) {
    throw new Error(
      `No se pudo iniciar sesión: ${JSON.stringify(acceso.cuerpo)}`,
    );
  }
  const token = await cliente.pedir("/api/auth/csrf");
  return { token: token.cuerpo.csrfToken, usuario: acceso.cuerpo.usuario };
}

async function instantanea(aliasPorId) {
  const documentos = await Reserva.find({
    estudiante: { $regex: `^${MARCA}` },
  })
    .sort({ estudiante: 1 })
    .lean();
  return documentos.map((documento) => ({
    estudiante: documento.estudiante,
    email: documento.email,
    sala: documento.sala,
    fecha: documento.fecha.toISOString().slice(0, 10),
    turno: documento.turno,
    personas: documento.personas,
    estado: documento.estado,
    propietario: aliasPorId.get(documento.propietario.toString()) ?? "[otro]",
  }));
}

async function main() {
  const limpiar = process.argv.includes("--limpiar");
  await conectarBaseDatos();

  // Siembra idempotente: solo afecta a los datos marcados como de entrega.
  await Reserva.deleteMany({ estudiante: { $regex: `^${MARCA}` } });
  await Usuario.deleteMany({ email: { $in: CUENTAS.map((c) => c.email) } });
  const claveHash = await bcrypt.hash(CLAVE, 12);
  const usuariosCreados = new Map();
  for (const cuenta of CUENTAS) {
    const usuario = await Usuario.create({
      email: cuenta.email,
      claveHash,
    });
    usuariosCreados.set(cuenta.alias, usuario);
  }
  const aliasPorId = new Map(
    CUENTAS.map((c) => [usuariosCreados.get(c.alias).id, c.alias]),
  );
  const reservasCreadas = new Map();
  for (const reserva of RESERVAS) {
    const documento = await Reserva.create({
      propietario: usuariosCreados.get(reserva.cuenta)._id,
      estudiante: reserva.estudiante,
      email: reserva.email,
      sala: reserva.sala,
      fecha: new Date(`${reserva.fecha}T00:00:00.000Z`),
      turno: reserva.turno,
      personas: reserva.personas,
      estado: reserva.estado,
    });
    reservasCreadas.set(reserva.alias, documento);
  }
  registrar(
    "siembra",
    `2 cuentas, ${reservasCreadas.size} reservas (2 por cuenta)`,
  );

  const app = crearApp({
    servicioReservas: crearServicioReservasMongo(),
    formatoRegistro: "dev",
  });
  const servidor = app.listen(0);
  await new Promise((resolver) => servidor.once("listening", resolver));
  const baseUrl = `http://127.0.0.1:${servidor.address().port}`;
  const clienteA = crearCliente(baseUrl);
  const clienteB = crearCliente(baseUrl);

  try {
    const sesionA = await iniciarSesion(clienteA, CUENTAS[0].email);
    const sesionB = await iniciarSesion(clienteB, CUENTAS[1].email);
    registrar(
      "sesiones",
      `cuenta-a=${sesionA.usuario.id !== undefined}, cuenta-b=${sesionB.usuario.id !== undefined}`,
    );

    // 1) Resultado observable de la corrección de la edición web.
    const r2 = RESERVAS.find((r) => r.alias === "R2");
    const idR2 = reservasCreadas.get("R2").id;
    const cuerpoEdicion = new URLSearchParams({
      _csrf: sesionA.token,
      estudiante: r2.estudiante,
      email: r2.email,
      fecha: r2.fecha,
      sala: r2.sala,
      turno: r2.turno,
      personas: String(r2.personas),
      estado: "Confirmada",
    });
    const edicion = await clienteA.pedir(`/reservas/${idR2}/editar`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: cuerpoEdicion.toString(),
    });
    const despuesEdicion = await Reserva.findById(idR2).lean();
    const edicionPropia = {
      respuestaHttp: edicion.estado,
      redirect: edicion.ubicacion?.replace(idR2, "R2"),
      estadoPersistido: despuesEdicion.estado,
      tipoDelEstado: typeof despuesEdicion.estado,
      propietarioConservado:
        despuesEdicion.propietario.toString() ===
        usuariosCreados.get("cuenta-a").id,
    };
    registrar("edición propia guardada", JSON.stringify(edicionPropia));

    // Operación descartable: se revierte para dejar el dataset original.
    cuerpoEdicion.set("estado", r2.estado);
    const reversion = await clienteA.pedir(`/reservas/${idR2}/editar`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: cuerpoEdicion.toString(),
    });
    const revertida = await Reserva.findById(idR2).lean();
    registrar(
      "reversión de la edición",
      `http=${reversion.estado}, estado=${revertida.estado}`,
    );

    // 2) Operación descartable vía API: crear y eliminar una reserva temporal.
    const temporal = {
      estudiante: `${MARCA}D1`,
      email: "entrega-u16-d1@ejemplo.invalid",
      sala: "Sala Sur",
      fecha: "2026-12-25",
      turno: "Mañana",
      personas: 3,
      estado: "Pendiente",
    };
    const creada = await clienteA.pedir("/api/reservas", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-CSRF-Token": sesionA.token,
      },
      body: JSON.stringify(temporal),
    });
    const eliminada = await clienteA.pedir(
      `/api/reservas/${creada.cuerpo.id}`,
      {
        method: "DELETE",
        headers: { "X-CSRF-Token": sesionA.token },
      },
    );
    registrar(
      "operación descartable (crear + eliminar)",
      `crear=${creada.estado}, eliminar=${eliminada.estado}`,
    );

    const antes = await instantanea(aliasPorId);
    const r1 = RESERVAS.find((r) => r.alias === "R1");
    const idR1 = reservasCreadas.get("R1").id;
    const cuerpoPermiso = {
      estudiante: r1.estudiante,
      email: r1.email,
      sala: r1.sala,
      fecha: r1.fecha,
      turno: r1.turno,
      personas: r1.personas,
      estado: "Rechazada",
    };

    // 3) Rechazo por CSRF: petición de escritura sin X-CSRF-Token.
    const sinToken = await clienteA.pedir(`/api/reservas/${idR1}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpoPermiso),
    });
    registrar(
      "rechazo CSRF",
      `http=${sinToken.estado}, error="${sinToken.cuerpo.error}"`,
    );

    // 4) Rechazo por permisos: cuenta-b intenta editar una reserva de cuenta-a.
    const ajena = await clienteB.pedir(`/api/reservas/${idR1}`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "X-CSRF-Token": sesionB.token,
      },
      body: JSON.stringify(cuerpoPermiso),
    });
    registrar(
      "rechazo por permisos",
      `http=${ajena.estado}, error="${ajena.cuerpo.error}"`,
    );

    const despues = await instantanea(aliasPorId);
    const intactos = JSON.stringify(antes) === JSON.stringify(despues);
    registrar("datos intactos tras rechazos", intactos);
    if (!intactos) throw new Error("Los rechazos modificaron los datos.");

    const porCuenta = {
      "cuenta-a": antes.filter((r) => r.propietario === "cuenta-a").length,
      "cuenta-b": antes.filter((r) => r.propietario === "cuenta-b").length,
    };
    registrar("reservas por cuenta", JSON.stringify(porCuenta));

    const aliasPorEstudiante = Object.fromEntries(
      RESERVAS.map((r) => [r.estudiante, r.alias]),
    );
    const reservasSanitizadas = antes.map((reserva) => ({
      alias: aliasPorEstudiante[reserva.estudiante],
      cuenta: reserva.propietario,
      estudiante: "[sanitizado]",
      email: enmascarar(reserva.email),
      sala: reserva.sala,
      fecha: reserva.fecha,
      turno: reserva.turno,
      personas: reserva.personas,
      estado: reserva.estado,
      propietario: reserva.propietario,
    }));

    const envExample = fs.readFileSync(
      path.join(__dirname, "..", ".env.example"),
      "utf8",
    );
    const ahora = new Date().toISOString();
    const hashAntes = crypto
      .createHash("sha256")
      .update(JSON.stringify(antes))
      .digest("hex");
    const hashDespues = crypto
      .createHash("sha256")
      .update(JSON.stringify(despues))
      .digest("hex");
    const directorioEvidencia = path.join(__dirname, "..", "evidencia");
    fs.mkdirSync(directorioEvidencia, { recursive: true });

    const exportacion = {
      generado: ahora,
      convencion:
        "Identificadores y emails sustituidos por alias; claves y hashes nunca se exportan.",
      cuentas: CUENTAS.map((c) => ({
        alias: c.alias,
        email: enmascarar(c.email),
        claveHash: "[redactado]",
        reservas: porCuenta[c.alias],
      })),
      reservas: reservasSanitizadas,
      operaciones: {
        edicionPropia: edicionPropia,
        reversibilidad: {
          descripcion: "La edición verificada se revirtió al estado original.",
          http: reversion.estado,
          estadoFinal: revertida.estado,
        },
        descartableApi: {
          descripcion: "Alta y baja de una reserva temporal.",
          crearHttp: creada.estado,
          eliminarHttp: eliminada.estado,
        },
      },
      rechazos: {
        csrf: {
          http: sinToken.estado,
          error: sinToken.cuerpo.error,
        },
        permisos: {
          http: ajena.estado,
          error: ajena.cuerpo.error,
        },
        datosIntactos: intactos,
        comparacion: {
          metodo: "sha256 de la instantanea canonica (sin datos en claro)",
          antes: crypto
            .createHash("sha256")
            .update(JSON.stringify(antes))
            .digest("hex"),
          despues: crypto
            .createHash("sha256")
            .update(JSON.stringify(despues))
            .digest("hex"),
        },
      },
      entornoEjemplo: envExample.trimEnd(),
    };
    fs.writeFileSync(
      path.join(directorioEvidencia, "exportacion-sanitizada.json"),
      `${JSON.stringify(exportacion, null, 2)}\n`,
    );

    const filasReservas = reservasSanitizadas
      .map(
        (r) =>
          `| ${r.alias} | ${r.cuenta} | ${r.sala} | ${r.fecha} | ${r.turno} | ${r.personas} | ${r.estado} |`,
      )
      .join("\n");
    const matriz = `# Evidencia de entrega — TP 16

Generada: ${ahora}

## Entorno de ejemplo (\`.env.example\`)

\`\`\`env
${envExample.trimEnd()}
\`\`\`

## Cuentas (2)

| Alias | Email enmascarado | Reservas |
| --- | --- | --- |
${CUENTAS.map((c) => `| ${c.alias} | ${enmascarar(c.email)} | ${porCuenta[c.alias]} |`).join("\n")}

## Reservas (4 — dos por cuenta)

| Alias | Cuenta | Sala | Fecha | Turno | Personas | Estado |
| --- | --- | --- | --- | --- | --- | --- |
${filasReservas}

## Corrección observable de la edición web

- Reserva R2: estado antes \`${r2.estado}\` → después \`${edicionPropia.estadoPersistido}\`.
- Tipo del estado persistido: \`${edicionPropia.tipoDelEstado}\` (textual, no booleano).
- Propietario conservado: **${edicionPropia.propietarioConservado}**.
- Respuesta HTTP: \`${edicionPropia.respuestaHttp}\` → redirect \`${edicionPropia.redirect}\`.
- La edición se revirtió (\`${reversion.estado}\`) para dejar el dataset original.

## Operaciones descartables

| Operación | Resultado |
| --- | --- |
| Edición propia + reversión | \`${edicion.estado}\` / \`${reversion.estado}\` |
| Alta de reserva temporal (API) | \`${creada.estado}\` |
| Baja de reserva temporal (API) | \`${eliminada.estado}\` |
| Reservas finales | ${antes.length} |

## Rechazos y comprobación posterior

| Intento | Respuesta HTTP | Mensaje | ¿Modificó datos? |
| --- | --- | --- | --- |
| PUT sin \`X-CSRF-Token\` | \`${sinToken.estado}\` | ${sinToken.cuerpo.error} | No |
| PUT de cuenta-b sobre reserva de cuenta-a | \`${ajena.estado}\` | ${ajena.cuerpo.error} | No |

**Instantánea antes vs. después de los rechazos: ${intactos ? "idéntica ✅" : "diferente ❌"}.**

Comparación por hash SHA-256 de la instantánea canónica (sin datos en claro):

- Antes: \`${hashAntes}\`
- Después: \`${hashDespues}\`

Los datos completos (sanitizados) están en \`evidencia/exportacion-sanitizada.json\`.
Para borrar las filas de prueba: \`npm run verificar:entrega -- --limpiar\`.
`;
    fs.writeFileSync(
      path.join(directorioEvidencia, "matriz-entrega.md"),
      matriz,
    );

    registrar(
      "archivos",
      "evidencia/matriz-entrega.md, evidencia/exportacion-sanitizada.json",
    );
  } finally {
    if (limpiar) {
      await Reserva.deleteMany({ estudiante: { $regex: `^${MARCA}` } });
      await Usuario.deleteMany({ email: { $in: CUENTAS.map((c) => c.email) } });
      registrar("limpieza", "datos de prueba eliminados");
    }
    await new Promise((resolver) => servidor.close(resolver));
    await desconectarBaseDatos();
  }
}

main().catch(async (error) => {
  console.error("[EVIDENCIA] Falló:", error.message);
  try {
    await desconectarBaseDatos();
  } catch {
    // La conexión pudo no haberse establecido.
  }
  process.exitCode = 1;
});
