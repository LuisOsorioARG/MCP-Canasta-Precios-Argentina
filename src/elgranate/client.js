import axios from 'axios';
import * as cheerio from 'cheerio';

export class ElGranateProductError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ElGranateProductError';
    this.status = status;
  }
}

export class ProductNotAvailableForSaleError extends ElGranateProductError {
  constructor(producto, nombre) {
    super('El producto no está disponible para la venta.', 404);
    this.name = 'ProductNotAvailableForSaleError';
    this.code = 'not-available-for-sale';
    this.producto = producto;
    this.nombre = nombre;
  }
}

function texto($, selector) {
  return $(selector).first().text().replace(/\s+/g, ' ').trim();
}

export function extraerProductoDelGranate(html, producto) {
  const $ = cheerio.load(html);
  const nombre = texto($, '[itemprop="name"]') || producto.nombre;
  const precioTexto = $('[itemprop="price"]').first().attr('content') ?? texto($, '[itemprop="price"]');
  const precio = Number(precioTexto);

  // El aviso de venta puede coexistir con un precio publicado. Como este servicio
  // releva precios, ese valor sigue siendo válido si es mayor a cero.
  if (!Number.isFinite(precio) || precio <= 0) {
    throw new ProductNotAvailableForSaleError(producto, nombre);
  }

  const moneda = $('[itemprop="priceCurrency"]').first().attr('content') ?? texto($, '[itemprop="priceCurrency"]');
  if (!moneda) throw new ElGranateProductError('La ficha de producto no contiene la moneda esperada.');

  return {
    id: producto.id,
    nombre,
    precio,
    moneda,
    url: $('link[rel="canonical"]').attr('href') ?? producto.url,
  };
}

export class ElGranateClient {
  constructor(http = axios.create({
    timeout: 10_000,
    headers: { Accept: 'text/html,application/xhtml+xml' },
  })) {
    this.http = http;
  }

  async consultarProducto(producto) {
    try {
      const response = await this.http.get(producto.url);
      return extraerProductoDelGranate(response.data, producto);
    } catch (error) {
      if (error instanceof ElGranateProductError) throw error;
      if (axios.isAxiosError(error)) {
        throw new ElGranateProductError(
          `Distribuidora El Granate no pudo responder (${error.response?.status ?? error.code ?? 'error de red'}).`,
          error.response?.status,
        );
      }
      throw error;
    }
  }
}
