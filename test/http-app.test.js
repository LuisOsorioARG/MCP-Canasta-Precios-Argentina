import test from 'node:test';
import assert from 'node:assert/strict';
import { crearApp, openapiSpec } from '../src/http/app.js';
import { ProductosCacheSqlite } from '../src/cache/productos-cache.js';

test('Swagger documenta la lista y la consulta de productos configurados', () => {
  const lista = openapiSpec.paths['/api/productos'].get;
  const registro = openapiSpec.paths['/api/precios'].post;
  const endpoint = openapiSpec.paths['/api/precios/{consulta}'].get;

  assert.equal(openapiSpec.openapi, '3.0.3');
  assert.ok(lista.responses[200]);
  assert.ok(registro.responses[201]);
  assert.deepEqual(registro.requestBody.content['application/json'].schema.required, [
    'consulta', 'fuente', 'url_consultada', 'consultado_en',
  ]);
  assert.equal(registro.responses[201].content['application/json'].schema.properties.producto.nullable, true);
  assert.equal(registro.responses[201].content['application/json'].schema.properties.error_actualizacion.nullable, true);
  assert.ok(endpoint.responses[200]);
  assert.ok(endpoint.responses[404]);
  assert.equal(endpoint.parameters[0].name, 'consulta');
});

test('POST /api/precios crea o actualiza una consulta por su campo consulta', (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  const app = crearApp({ cache });
  const ruta = app.router.stack.find((capa) => capa.route?.path === '/api/precios').route;
  const handler = ruta.stack.find((capa) => capa.method === 'post').handle;
  const entrada = {
    consulta: 'Consulta HTTP manual',
    fuente: 'distribuidora_el_granate',
    url_consultada: 'https://example.com/producto',
    consultado_en: '2026-11-30T14:13:12.386Z',
  };

  const crearRespuesta = () => ({
    codigo: 200,
    cuerpo: null,
    status(codigo) { this.codigo = codigo; return this; },
    json(cuerpo) { this.cuerpo = cuerpo; return this; },
  });
  const primeraRespuesta = crearRespuesta();
  const segundaRespuesta = crearRespuesta();
  handler({ body: entrada }, primeraRespuesta);
  handler({ body: { ...entrada, url_consultada: 'https://example.com/producto-actualizado' } }, segundaRespuesta);

  assert.equal(primeraRespuesta.codigo, 201);
  assert.equal(segundaRespuesta.codigo, 201);
  assert.equal(segundaRespuesta.cuerpo.producto, null);
  assert.equal(cache.database.prepare('SELECT COUNT(*) AS cantidad FROM cache_consultas WHERE consulta = ?').get(entrada.consulta).cantidad, 1);
});

test('GET /api/precios/{consulta} actualiza una consulta manual sin producto', async (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  const entrada = {
    consulta: "Crema Rich's Bettercreme Chantilly por 907 Grs",
    fuente: 'distribuidora_el_granate',
    url_consultada: 'https://example.com/crema-rich',
    consultado_en: '2026-11-30T14:13:12.386Z',
  };
  cache.guardarConsultaPendiente(entrada);
  let llamadas = 0;
  const client = {
    consultarProducto: async (producto) => {
      llamadas += 1;
      return { ...producto, precio: 9000, moneda: 'ARS' };
    },
  };
  const app = crearApp({ cache, client });
  const ruta = app.router.stack.find((capa) => capa.route?.path === '/api/precios/:consulta').route;
  const handler = ruta.stack.find((capa) => capa.method === 'get').handle;
  const crearRespuesta = () => ({
    codigo: 200,
    cuerpo: null,
    status(codigo) { this.codigo = codigo; return this; },
    json(cuerpo) { this.cuerpo = cuerpo; return this; },
  });

  const primeraRespuesta = crearRespuesta();
  await handler({ params: { consulta: entrada.consulta } }, primeraRespuesta);
  const segundaRespuesta = crearRespuesta();
  await handler({ params: { consulta: entrada.consulta } }, segundaRespuesta);

  assert.equal(primeraRespuesta.codigo, 200);
  assert.equal(primeraRespuesta.cuerpo.producto.precio, 9000);
  assert.equal(primeraRespuesta.cuerpo.dataCache, false);
  assert.equal(segundaRespuesta.cuerpo.dataCache, true);
  assert.equal(llamadas, 1);
});
