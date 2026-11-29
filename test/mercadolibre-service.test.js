import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarPreciosProducto } from '../src/mercadolibre/service.js';
import { MercadoLibreClient, MercadoLibreConfigurationError } from '../src/mercadolibre/client.js';

test('devuelve las primeras publicaciones sin cambiar su orden', async () => {
  const client = {
    async buscarPublicaciones() {
      return {
        paging: { total: 12 },
        results: [
          { id: 'MLA1', title: 'Chocolate A 1 kg', price: 10000, currency_id: 'ARS', permalink: 'https://example.com/1' },
          { id: 'MLA2', title: 'Chocolate B 1 kg', price: 12000, currency_id: 'ARS', permalink: 'https://example.com/2' },
        ],
      };
    },
  };
  const resultado = await buscarPreciosProducto(client, { consulta: 'chocolate cobertura 1 kg', limite: 10 });
  assert.equal(resultado.sitio, 'MLA');
  assert.equal(resultado.cantidad_encontrada, 2);
  assert.equal(resultado.total_coincidencias, 12);
  assert.deepEqual(resultado.productos.map(({ posicion, nombre, precio }) => ({ posicion, nombre, precio })), [
    { posicion: 1, nombre: 'Chocolate A 1 kg', precio: 10000 },
    { posicion: 2, nombre: 'Chocolate B 1 kg', precio: 12000 },
  ]);
  assert.ok(Number.isNaN(Date.parse(resultado.consultado_en)) === false);
});

test('requiere un access token antes de consultar Mercado Libre', async () => {
  const client = new MercadoLibreClient({ get: async () => ({ data: {} }) }, '');

  await assert.rejects(
    () => client.buscarPublicaciones({ consulta: 'chocolate', limite: 10 }),
    MercadoLibreConfigurationError,
  );
});
