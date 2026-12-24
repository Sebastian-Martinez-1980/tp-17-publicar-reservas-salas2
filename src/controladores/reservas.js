const { URLSearchParams } = require("node:url");
const {
  salasPermitidas,
  turnosPermitidos,
  estadosPermitidos,
} = require("../modelos/reserva");
const { leerCriterios } = require("../servicios/criterios-reservas");

function crearControladorReservas(servicio) {
  async function mostrarAutor(req, res) {
    const autor = await servicio.obtenerAutor(
      req.params.id,
      req.session.usuario.id,
    );
    res.render("reservas/autor", { titulo: "Cuenta creadora", autor });
  }
  async function autorApi(req, res) {
    const autor = await servicio.obtenerAutor(
      req.params.id,
      req.session.usuario.id,
    );
    res.json({ autor });
  }

  async function listar(req, res) {
    const criterios = leerCriterios(req.query);
    const resultado = await servicio.buscar(criterios);
    function enlacePagina(pagina) {
      const parametros = new URLSearchParams({
        q: criterios.q,
        sala: criterios.sala,
        orden: criterios.orden,
        limite: String(criterios.limite),
        pagina: String(pagina),
      });
      return `/reservas?${parametros.toString()}`;
    }
    res.render("reservas/lista", {
      titulo: "Reservas",
      reservas: resultado.datos,
      criterios,
      resultado,
      enlacePagina,
    });
  }

  async function consultarApi(req, res) {
    const criterios = leerCriterios(req.query);
    const resultado = await servicio.buscar(criterios);
    res.json(resultado);
  }
  function mostrarFormulario(req, res) {
    res.render("reservas/nueva", {
      titulo: "Nueva reserva",
      errores: [],
      valores: {},
      salasPermitidas,
      turnosPermitidos,
      estadosPermitidos,
    });
  }

  async function mostrarDetalle(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe una reserva con ese identificador.",
      });
    }
    res.render("reservas/detalle", {
      titulo: reserva.estudiante,
      reserva,
    });
  }

  async function crear(req, res) {
    await servicio.crear(req.reservaValidada, req.session.usuario.id);
    res.redirect("/reservas");
  }

  async function mostrarEdicion(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva que querés editar.",
      });
    }
    return res.render("reservas/editar", {
      titulo: "Editar reserva",
      error: null,
      id: reserva.id,
      valores: { ...reserva },
    });
  }

  //eliminar
  async function mostrarEliminacion(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe el registro solicitado.",
      });
    }

    return res.render("reservas/eliminar", {
      titulo: "Confirmar eliminación",
      error: null,
      reserva,
    });
  }
  //fin eliminar

  async function guardarEdicion(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva ya no existe. No se guardaron cambios.",
      });
    }
    const datos = req.body ?? {};
    const permitidos = [
      "estudiante",
      "email",
      "fecha",
      "sala",
      "turno",
      "personas",
      "estado",
    ];
    const valores = Object.fromEntries(
      permitidos.map((campo) => [
        campo,
        typeof datos[campo] === "string" ? datos[campo].trim() : "",
      ]),
    );
    const personas = valores.personas === "" ? NaN : Number(valores.personas);
    const fechaValida =
      /^\d{4}-\d{2}-\d{2}$/.test(valores.fecha) &&
      !Number.isNaN(new Date(`${valores.fecha}T00:00:00.000Z`).getTime()) &&
      new Date(`${valores.fecha}T00:00:00.000Z`).toISOString().slice(0, 10) ===
        valores.fecha;
    const camposExtra = Object.keys(datos).some(
      (campo) => !permitidos.includes(campo),
    );
    const emailValido = /^[^\s@]+@[^\s@]+$/.test(valores.email);
    const datosValidos =
      !camposExtra &&
      Boolean(valores.estudiante) &&
      emailValido &&
      fechaValida &&
      salasPermitidas.includes(valores.sala) &&
      turnosPermitidos.includes(valores.turno) &&
      Number.isInteger(personas) &&
      personas >= 1 &&
      personas <= 6 &&
      estadosPermitidos.includes(valores.estado);

    if (!datosValidos) {
      return res.status(400).render("reservas/editar", {
        titulo: "Editar reserva",
        error:
          "Revisá los datos: completá los campos, ingresá un email válido, una fecha válida y entre 1 y 6 personas.",
        id: reserva.id,
        valores,
        salasPermitidas,
        turnosPermitidos,
        estadosPermitidos,
      });
    }

    const datosEdicion = {
      estudiante: valores.estudiante,
      email: valores.email,
      fecha: valores.fecha,
      sala: valores.sala,
      turno: valores.turno,
      personas,
      estado: valores.estado,
    };

    // Se conserva el ID y el formulario antes de escribir en MongoDB.
    // El manejador de errores puede volver a mostrar exactamente estos datos.
    res.locals.formularioEdicion = {
      id: reserva.id,
      valores: { ...datosEdicion, fecha: valores.fecha },
    };

    const reemplazo = {
      estudiante: valores.estudiante.trim(),
      email: valores.email.trim(),
      fecha: valores.fecha.trim(),
      sala: valores.sala.trim(),
      turno: valores.turno.trim(),
      personas,
      estado: valores.estado,
    };

    const actualizado = await servicio.reemplazar(
      reserva.id,
      reemplazo,
      req.session.usuario.id,
    );

    if (!actualizado) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva ya no existe. No se guardaron cambios.",
      });
    }

    return res.redirect(303, `/reservas/${actualizado.id}`);
  }

  async function mostrarCambioParcial(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    res.render("reservas/estado", {
      titulo: "Cambiar estado",
      error: null,
      id: reserva.id,
      valores: { estado: reserva.estado },
      estadosPermitidos,
    });
  }

  async function guardarCambioParcial(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    const datos = req.body ?? {};
    const valores = {
      estado: typeof datos.estado === "string" ? datos.estado.trim() : "",
    };
    const campoValido = estadosPermitidos.includes(valores.estado);
    if (Object.keys(datos).length !== 1 || !campoValido) {
      return res.status(400).render("reservas/estado", {
        titulo: "Cambiar estado",
        error: "Enviá únicamente estado con una de las opciones indicadas.",
        id: reserva.id,
        valores,
        estadosPermitidos,
      });
    }
    res.locals.formularioParcial = { id: reserva.id, valores };
    const cambios = { estado: valores.estado };
    const actualizado = await servicio.actualizar(
      reserva.id,
      cambios,
      req.session.usuario.id,
    );
    if (!actualizado) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    res.redirect(303, `/reservas/${actualizado.id}`);
  }

  async function eliminarWeb(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    const datos = req.body ?? {};
    if (Object.keys(datos).length !== 1 || datos.confirmar !== "si") {
      return res.status(400).render("reservas/eliminar", {
        titulo: "Confirmar eliminación",
        error: "La eliminación requiere confirmar desde este formulario.",
        reserva,
      });
    }
    const eliminado = await servicio.eliminar(
      reserva.id,
      req.session.usuario.id,
    );
    if (!eliminado) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    res.redirect(303, "/reservas");
  }
  async function listarApi(req, res) {
    const permitidos = ["sala", "orden"];
    for (const campo of Object.keys(req.query)) {
      if (!permitidos.includes(campo)) {
        return res.status(400).json({ error: "Parámetro no permitido." });
      }
    }
    const sala = req.query.sala;
    if (sala !== undefined) {
      if (typeof sala !== "string" || sala.trim() === "") {
        return res
          .status(400)
          .json({ error: "El texto de sala debe tener contenido." });
      }
    }
    let orden = "estudiante";
    if (req.query.orden !== undefined) {
      orden = req.query.orden;
      if (
        orden !== "estudiante" &&
        orden !== "personas-asc" &&
        orden !== "personas-desc"
      ) {
        return res.status(400).json({ error: "Orden no permitido." });
      }
    }
    const resultado = await servicio.consultar(sala, orden);
    res.json(resultado);
  }

  async function obtenerApi(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).json({ error: "Reserva no encontrada." });
    }
    res.json(reserva);
  }

  async function crearApi(req, res) {
    const reserva = await servicio.crear(
      req.reservaValidada,
      req.session.usuario.id,
    );
    return res
      .location(`/api/reservas/${reserva.id}`)
      .status(201)
      .json(reserva);
  }

  async function eliminarApi(req, res) {
    const eliminado = await servicio.eliminar(
      req.params.id,
      req.session.usuario.id,
    );
    if (!eliminado) {
      return res.status(404).json({ error: "Recurso no encontrado." });
    }
    res.status(204).end();
  }

  async function reemplazarApi(req, res) {
    const reserva = await servicio.reemplazar(
      req.params.id,
      req.cambiosValidos,
      req.session.usuario.id,
    );
    if (!reserva) {
      return res.status(404).json({ error: "Recurso no encontrado." });
    }
    res.json(reserva);
  }

  async function actualizarApi(req, res) {
    const reserva = await servicio.actualizar(
      req.params.id,
      req.cambiosValidos,
      req.session.usuario.id,
    );
    if (!reserva) {
      return res.status(404).json({ error: "Recurso no encontrado." });
    }
    res.json(reserva);
  }

  return {
    mostrarAutor,
    autorApi,
    listar,
    consultarApi,
    mostrarFormulario,
    mostrarDetalle,
    crear,
    mostrarEdicion,
    guardarEdicion,
    mostrarCambioParcial,
    guardarCambioParcial,
    mostrarEliminacion,
    eliminar: eliminarWeb,
    listarApi,
    obtenerApi,
    crearApi,
    eliminarApi,
    reemplazarApi,
    actualizarApi,
  };
}

module.exports = { crearControladorReservas };
