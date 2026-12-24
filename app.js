const express = require("express");
const ejs = require("ejs");
const { conectarBaseDatos } = require("./src/config/base-datos");
const { Usuario } = require("./src/modelos/usuario");
const {
  crearServicioReservasMongo,
} = require("./src/servicios/reservas-mongo");
const { crearApp } = require("./src/crear-app");

const entrada = express();
let preparacion;

async function prepararAplicacion() {
  await conectarBaseDatos();
  await Usuario.init();
  const app = crearApp({
    servicioReservas: crearServicioReservasMongo(),
    formatoRegistro: "combined",
  });
  app.engine("ejs", ejs.renderFile);
  app.set("trust proxy", 1);
  return app;
}

entrada.use(async (req, res, next) => {
  if (!preparacion) {
    preparacion = prepararAplicacion().catch((error) => {
      preparacion = undefined;
      throw error;
    });
  }
  let app;
  try {
    app = await preparacion;
  } catch (error) {
    console.error("Fallo al preparar la aplicación:", error.name);
    const mensaje = "Servicio temporalmente no disponible.";
    res.set("Cache-Control", "no-store");
    if (req.path.startsWith("/api/")) {
      return res.status(503).json({ error: mensaje });
    }
    return res.status(503).type("text").send(mensaje);
  }
  return app(req, res, next);
});

module.exports = entrada;
