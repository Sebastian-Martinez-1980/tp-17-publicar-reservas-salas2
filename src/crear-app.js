const { crearServicioClima } = require("./servicios/clima");
const { crearControladorClima } = require("./controladores/clima");
const helmet = require("helmet");
const { protegerFormularios } = require("./middleware/csrf");
const express = require("express");
const expressLayouts = require("express-ejs-layouts");
const morgan = require("morgan");
const path = require("node:path");
const {
  crearIdentificadorSolicitud,
  medirDuracion,
} = require("./middleware/solicitudes");
const { crearManejadorErrores } = require("./middleware/errores");
const { crearControladorReservas } = require("./controladores/reservas");
const { crearRouterReservas } = require("./rutas/reservas");
const { crearRouterReservasApi } = require("./rutas/reservas-api");
const { crearRouterAuth, crearRouterAuthApi } = require("./rutas/auth");
const { crearSesion, compartirUsuario } = require("./config/sesion");

function crearApp({ servicioReservas, formatoRegistro }) {
  const app = express();
  const clima = crearControladorClima(crearServicioClima());
  app.locals.usuario = null;
  app.locals.csrfToken = "";
  const controlador = crearControladorReservas(servicioReservas);

  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "..", "views"));
  app.set("layout", "layouts/main");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "upgrade-insecure-requests":
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
      strictTransportSecurity: process.env.NODE_ENV === "production",
    }),
  );
  app.use(morgan(formatoRegistro));
  app.use(crearIdentificadorSolicitud());
  app.use(medirDuracion);
  app.use(expressLayouts);
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use(crearSesion());
  app.use(compartirUsuario);
  app.use(protegerFormularios);
  app.use("/auth", crearRouterAuth());
  app.use("/api/auth", crearRouterAuthApi());
  app.get("/", (req, res) => {
    res.render("inicio", { titulo: "Reservas de Salas" });
  });

  app.get("/estado", (req, res) => {
    res.json({ estado: "activo", servicio: "reservas-salas" });
  });
  app.get("/clima", clima.mostrar);
  app.get("/api/clima", clima.responderApi);

  //app.get("/clima", async (req, res) => {
  //  const resultado = await clima.consultarClima();
  //  res.status(resultado.estado).render("clima", {
  //    titulo: "Clima de la ciudad",
  //    clima: resultado.datos,
  //    error: resultado.error,
  //  });
  //});
  //app.get("/api/clima", async (req, res) => {
  //  const resultado = await clima.consultarClima();
  //  if (resultado.error) {
  //    return res.status(resultado.estado).json({ error: resultado.error });
  //  }
  //  res.status(resultado.estado).json(resultado.datos);
  //});

  app.use("/api/reservas", crearRouterReservasApi(controlador));
  app.use("/reservas", crearRouterReservas(controlador));
  app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "Ruta no encontrada." });
    }
    return res.status(404).render("no-encontrado", {
      titulo: "Página no encontrada",
      mensaje: "La dirección solicitada no existe.",
    });
  });
  app.use(
    crearManejadorErrores({
      vistaFormulario: "reservas/nueva",
      tituloFormulario: "Nueva reserva",
    }),
  );
  return app;
}
module.exports = { crearApp };
