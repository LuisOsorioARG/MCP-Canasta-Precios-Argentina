const SITE_ID = 'MLA';

function normalizarPublicacion(item, posicion) {
  return {
    posicion,
    nombre: item.title ?? null,
    precio: item.price ?? null,
    moneda: item.currency_id ?? null,
    url: item.permalink ?? null,
    id_publicacion: item.id ?? null,
  };
}

/** Busca y conserva el orden de relevancia devuelto por Mercado Libre. */
export async function buscarPreciosProducto(client, { consulta, limite = 10 }) {
  const data = await client.buscarPublicaciones({ consulta, limite });
  const resultados = Array.isArray(data.results) ? data.results.slice(0, limite) : [];

  return {
    consulta,
    sitio: SITE_ID,
    cantidad_encontrada: resultados.length,
    total_coincidencias: data.paging?.total ?? null,
    consultado_en: new Date().toISOString(),
    productos: resultados.map((item, indice) => normalizarPublicacion(item, indice + 1)),
  };
}
