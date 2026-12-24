function crearControladorClima(servicioClima) {
  async function consultar(res) {
    const resultado = await servicioClima.consultarClima();
    res.status(resultado.estado);
    return resultado;
  }
  async function mostrar(req, res) {
    const { datos, error } = await consultar(res);
    res.render("clima", { titulo: "Clima de la ciudad", clima: datos, error });
  }

  async function responderApi(req, res) {
    const { datos, error } = await consultar(res);
    res.json(error ? { error } : datos);
  }
  return { mostrar, responderApi };
}
module.exports = { crearControladorClima };
