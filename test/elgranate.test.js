import test from 'node:test';
import assert from 'node:assert/strict';
import { extraerProductoDelGranate, ProductNotAvailableForSaleError } from '../src/elgranate/client.js';
import { obtenerProductoConfigurado } from '../src/elgranate/catalog.js';
import { consultarProducto } from '../src/elgranate/service.js';

const alpino = obtenerProductoConfigurado('alpino-repostero-semiamargo-1kg');
const confites = obtenerProductoConfigurado('confites-frutales-lentejas-1kg');

const htmlProducto = `
  <html><head><link rel="canonical" href="https://www.distribuidoraelgranate.com.ar/shop/1098" /></head>
  <body>
    <h1 itemprop="name">Alpino Repostero Alta Fluidez Semiamargo 1 Kg</h1>
    <span itemprop="price">12000.0</span>
    <span itemprop="priceCurrency">ARS</span>
  </body></html>`;

test('extrae los datos estructurados de una ficha disponible', () => {
  assert.deepEqual(extraerProductoDelGranate(htmlProducto, alpino), {
    id: 'alpino-repostero-semiamargo-1kg',
    nombre: 'Alpino Repostero Alta Fluidez Semiamargo 1 Kg',
    precio: 12000,
    moneda: 'ARS',
    url: 'https://www.distribuidoraelgranate.com.ar/shop/1098',
  });
});

test('conserva el precio publicado aunque la ficha avise que no está a la venta', () => {
  const htmlConAviso = `
    <h1 itemprop="name">Alpino Repostero Alta Fluidez Semiamargo 1 Kg</h1>
    <span itemprop="price">12000.0</span>
    <span itemprop="priceCurrency">ARS</span>
    <h3>Not Available For Sale</h3>`;

  assert.equal(extraerProductoDelGranate(htmlConAviso, alpino).precio, 12000);
});

test('marca como no disponible una ficha sin precio de venta', () => {
  const htmlNoDisponible = `
    <h1 itemprop="name">Confites Frutales Lentejas Chicas por 1 Kg</h1>
    <span itemprop="price">0.0</span>`;

  assert.throws(
    () => extraerProductoDelGranate(htmlNoDisponible, confites),
    (error) => error instanceof ProductNotAvailableForSaleError && error.code === 'not-available-for-sale' && error.status === 404,
  );
});

test('el servicio consulta el producto configurado', async () => {
  const client = {
    consultarProducto: async () => ({ id: alpino.id, nombre: 'Alpino', precio: 12000, moneda: 'ARS', url: 'https://example.com' }),
  };
  const resultado = await consultarProducto(client, alpino);

  assert.equal(resultado.fuente, 'distribuidora_el_granate');
  assert.equal(resultado.producto.precio, 12000);
});
