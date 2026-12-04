import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { extraerProductoDelGranate, ProductNotAvailableForSaleError } from '../src/elgranate/client.js';
import { obtenerProductoConfigurado } from '../src/elgranate/catalog.js';
import { consultarProducto } from '../src/elgranate/service.js';
import { ProductosCacheSqlite } from '../src/cache/productos-cache.js';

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
  assert.equal(resultado.dataCache, false);
});

test('devuelve el registro SQLite vigente sin volver a consultar El Granate', async (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  const ahora = new Date('2026-11-30T12:00:00.000Z');
  let llamadas = 0;
  const client = {
    consultarProducto: async () => {
      llamadas += 1;
      return { id: alpino.id, nombre: 'Alpino', precio: 12000, moneda: 'ARS', url: alpino.url };
    },
  };

  await consultarProducto(client, alpino, { cache, ahora: () => ahora });
  const resultado = await consultarProducto(client, alpino, { cache, ahora: () => ahora });

  assert.equal(llamadas, 1);
  assert.equal(resultado.producto.precio, 12000);
  assert.equal(resultado.error_actualizacion, null);
  assert.equal(resultado.dataCache, true);
});

test('refresca el registro SQLite que venció hace más de 24 horas', async (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  let precio = 12000;
  const client = {
    consultarProducto: async () => ({ id: alpino.id, nombre: 'Alpino', precio: precio++, moneda: 'ARS', url: alpino.url }),
  };
  await consultarProducto(client, alpino, { cache, ahora: () => new Date('2026-11-29T10:00:00.000Z') });

  const resultado = await consultarProducto(client, alpino, {
    cache,
    ahora: () => new Date('2026-11-30T10:00:00.001Z'),
  });

  assert.equal(resultado.producto.precio, 12001);
  assert.equal(resultado.consultado_en, '2026-11-30T10:00:00.001Z');
  assert.equal(resultado.dataCache, false);
});

test('conserva el último precio y registra el error si no puede actualizarlo', async (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  const exito = {
    consultarProducto: async () => ({ id: alpino.id, nombre: 'Alpino', precio: 12000, moneda: 'ARS', url: alpino.url }),
  };
  await consultarProducto(exito, alpino, { cache, ahora: () => new Date('2026-11-29T10:00:00.000Z') });

  const fallo = new Error('Tiempo de espera agotado');
  fallo.status = 503;
  const resultado = await consultarProducto({ consultarProducto: async () => { throw fallo; } }, alpino, {
    cache,
    ahora: () => new Date('2026-11-30T11:00:00.000Z'),
  });

  assert.equal(resultado.producto.precio, 12000);
  assert.equal(resultado.consultado_en, '2026-11-29T10:00:00.000Z');
  assert.equal(resultado.dataCache, false);
  assert.deepEqual(resultado.error_actualizacion, {
    ocurrido_en: '2026-11-30T11:00:00.000Z',
    mensaje: 'Tiempo de espera agotado',
    status: 503,
  });
});

test('registra el error SQLite aunque todavía no exista un precio anterior', async (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  const fallo = new Error('Error de red');

  await assert.rejects(
    consultarProducto({ consultarProducto: async () => { throw fallo; } }, alpino, { cache }),
    /Error de red/,
  );

  const registro = cache.obtener('distribuidora_el_granate', alpino.id);
  assert.equal(registro.error_actualizacion.mensaje, 'Error de red');
  assert.ok(registro.error_actualizacion.ocurrido_en);
});

test('asigna consultaID numérico automático y conserva la clave consulta al actualizar', (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  const entrada = {
    consulta: 'Consulta manual',
    fuente: 'distribuidora_el_granate',
    url_consultada: 'https://example.com/producto',
    consultado_en: '2026-11-30T14:13:12.386Z',
  };

  cache.guardarConsultaPendiente(entrada);
  const actualizado = cache.guardarConsultaPendiente({
    ...entrada,
    url_consultada: 'https://example.com/producto-actualizado',
  });

  assert.equal(actualizado.url_consultada, 'https://example.com/producto-actualizado');
  assert.equal(actualizado.consultaID, 1);
  assert.equal(actualizado.producto, null);
  assert.equal(actualizado.error_actualizacion, null);
  assert.equal(cache.database.prepare('SELECT COUNT(*) AS cantidad FROM cache_consultas WHERE consulta = ?').get(entrada.consulta).cantidad, 1);
});

test('migra una tabla cache_consultas existente y asigna consultaID a sus registros', (t) => {
  const database = new Database(':memory:');
  database.exec(`
    CREATE TABLE cache_consultas (
      consulta TEXT NOT NULL PRIMARY KEY,
      fuente TEXT NOT NULL,
      url_consultada TEXT NOT NULL,
      consultado_en TEXT,
      producto_id TEXT,
      producto_nombre TEXT,
      precio REAL,
      moneda TEXT,
      producto_url TEXT,
      error_actualizacion TEXT
    );
    INSERT INTO cache_consultas (consulta, fuente, url_consultada)
    VALUES ('Consulta anterior', 'distribuidora_el_granate', 'https://example.com/anterior');
  `);
  const cache = new ProductosCacheSqlite({ database });
  t.after(() => cache.cerrar());

  const registro = cache.obtenerPorConsulta('Consulta anterior');
  assert.equal(registro.consultaID, 1);
  assert.equal(registro.consulta, 'Consulta anterior');
  assert.equal(
    cache.database.prepare("SELECT type FROM pragma_table_info('cache_consultas') WHERE name = 'consultaID'").get().type,
    'INTEGER',
  );
});

test('lista las consultas almacenadas en SQLite', (t) => {
  const cache = new ProductosCacheSqlite({ ruta: ':memory:' });
  t.after(() => cache.cerrar());
  cache.guardarConsultaPendiente({
    consulta: 'Consulta listada', fuente: 'distribuidora_el_granate',
    url_consultada: 'https://example.com/listada', consultado_en: '2026-11-30T14:13:12.386Z',
  });

  assert.equal(cache.listarConsultas()[0].consulta, 'Consulta listada');
});
