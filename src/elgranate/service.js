import { esRegistroVigente, FUENTE_EL_GRANATE } from '../cache/productos-cache.js';

export async function consultarProducto(client, producto, { cache, ahora = () => new Date() } = {}) {
  const registroCache = cache?.obtenerPorConsulta(producto.nombre);
  if (registroCache && esRegistroVigente(registroCache, ahora())) {
    return { ...registroCache, dataCache: true };
  }

  try {
    const productoConsultado = await client.consultarProducto(producto);
    const resultado = {
      consulta: producto.nombre,
      fuente: FUENTE_EL_GRANATE,
      url_consultada: producto.url,
      consultado_en: ahora().toISOString(),
      producto: productoConsultado,
      error_actualizacion: null,
    };
    const resultadoGuardado = cache ? cache.guardarExito(resultado) : resultado;
    return { ...resultadoGuardado, dataCache: false };
  } catch (error) {
    const registroConError = cache?.guardarError({
      fuente: FUENTE_EL_GRANATE,
      producto,
      error,
      ocurridoEn: ahora().toISOString(),
    });

    // Si ya había un precio anterior, se entrega como dato desactualizado junto
    // con el error para que el consumidor sepa que no pudo refrescarse.
    if (registroConError?.producto) return { ...registroConError, dataCache: false };
    if (registroConError?.error_actualizacion) error.error_actualizacion = registroConError.error_actualizacion;
    error.dataCache = false;
    throw error;
  }
}
