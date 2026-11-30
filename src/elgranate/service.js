export async function consultarProducto(client, producto) {
  const productoConsultado = await client.consultarProducto(producto);
  return {
    consulta: producto.nombre,
    fuente: 'distribuidora_el_granate',
    url_consultada: producto.url,
    consultado_en: new Date().toISOString(),
    producto: productoConsultado,
  };
}
