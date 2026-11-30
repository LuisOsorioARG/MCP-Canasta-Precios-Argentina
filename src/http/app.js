import express from 'express';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { z } from 'zod';
import { ElGranateClient, ElGranateProductError, ProductNotAvailableForSaleError } from '../elgranate/client.js';
import { PRODUCTOS_EL_GRANATE, obtenerProductoConfigurado } from '../elgranate/catalog.js';
import { consultarProducto } from '../elgranate/service.js';
import { ProductosCacheSqlite } from '../cache/productos-cache.js';

const productIds = PRODUCTOS_EL_GRANATE.map((producto) => producto.id);
const altaConsultaSchema = z.object({
  consulta: z.string().min(1),
  fuente: z.string().min(1),
  url_consultada: z.url(),
  consultado_en: z.iso.datetime(),
});

function idDeConsultaManual(consulta) {
  const id = consulta
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `manual-${id || 'producto'}`;
}
const productoSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', enum: productIds },
    nombre: { type: 'string' },
    precio: { type: 'number', example: 12000 },
    moneda: { type: 'string', example: 'ARS' },
    url: { type: 'string', format: 'uri' },
  },
};

const openapiDefinition = {
  openapi: '3.0.3',
  info: {
    title: 'Precios | Distribuidora El Granate',
    version: '0.4.0',
    description: 'Consulta fichas públicas y administra consultas almacenadas en SQLite. Si una ficha informa que no está a la venta o no muestra precio, responde 404 con code not-available-for-sale.',
  },
  paths: {
    '/api/productos': {
      get: {
        summary: 'Lista las consultas guardadas en la base de datos',
        responses: { 200: { description: 'Consultas almacenadas en SQLite.' } },
      },
    },
    '/api/precios': {
      post: {
        summary: 'Registra una consulta de precio',
        description: 'Incorpora o actualiza una consulta manual en la base de datos usando consulta como clave única. Los campos de producto y de error se crean inicialmente en null.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['consulta', 'fuente', 'url_consultada', 'consultado_en'],
                properties: {
                  consulta: { type: 'string', example: 'Alpino Repostero Alta Fluidez Semiamargo 1 Kg' },
                  fuente: { type: 'string', example: 'distribuidora_el_granate' },
                  url_consultada: { type: 'string', format: 'uri', example: 'https://www.distribuidoraelgranate.com.ar/shop/1098-alpino-repostero-alta-fluidez-semiamargo-1-kg-4132?category=1' },
                  consultado_en: { type: 'string', format: 'date-time', example: '2026-11-30T14:13:12.386Z' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Consulta registrada correctamente; los campos aún no obtenidos quedan en null.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    consulta: { type: 'string' },
                    fuente: { type: 'string' },
                    url_consultada: { type: 'string', format: 'uri' },
                    consultado_en: { type: 'string', format: 'date-time' },
                    producto: { type: 'object', nullable: true, example: null },
                    error_actualizacion: { type: 'object', nullable: true, example: null },
                  },
                },
              },
            },
          },
          400: { description: 'Datos de entrada inválidos.' },
        },
      },
    },
    '/api/precios/{consulta}': {
      get: {
        summary: 'Obtiene una consulta por su clave consulta',
        parameters: [{
          name: 'consulta', in: 'path', required: true,
          description: 'Texto exacto de consulta guardado en SQLite. Si no tiene un producto vigente, consulta El Granate y actualiza el mismo registro. También admite los IDs históricos de productos configurados.',
          schema: { type: 'string' },
        }],
        responses: {
          200: { description: 'Datos actuales o último dato almacenado. error_actualizacion indica que no se pudo refrescar.', content: { 'application/json': { schema: { type: 'object', properties: { consulta: { type: 'string' }, fuente: { type: 'string' }, url_consultada: { type: 'string', format: 'uri' }, consultado_en: { type: 'string', format: 'date-time' }, producto: productoSchema, dataCache: { type: 'boolean', description: 'true si se respondió sin consultar El Granate; false si se intentó consultar la fuente.' }, error_actualizacion: { nullable: true, type: 'object', properties: { ocurrido_en: { type: 'string', format: 'date-time' }, mensaje: { type: 'string' }, status: { type: 'number' } } } } } } } },
          404: { description: 'La consulta no existe o el producto no está disponible para la venta.', content: { 'application/json': { schema: { type: 'object', properties: { code: { type: 'string', example: 'not-available-for-sale' }, consulta: { type: 'string' }, nombre: { type: 'string' }, mensaje: { type: 'string' } } } } } },
          502: { description: 'No fue posible obtener o interpretar la ficha del producto.' },
        },
      },
    },
  },
};

export const openapiSpec = swaggerJsdoc({ definition: openapiDefinition, apis: [] });

export function crearApp({ client = new ElGranateClient(), cache = new ProductosCacheSqlite() } = {}) {
  const app = express();
  app.use(express.json());
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec, { explorer: true }));

  app.get('/api/productos', (_req, res) => {
    const productos = cache.listarConsultas().map((registro) => ({ ...registro, dataCache: true }));
    return res.json({ productos });
  });

  app.post('/api/precios', (req, res) => {
    const validacion = altaConsultaSchema.safeParse(req.body);
    if (!validacion.success) {
      return res.status(400).json({
        error: 'Los datos de la consulta no son válidos.',
        detalle: z.treeifyError(validacion.error),
      });
    }

    const registro = cache.guardarConsultaPendiente(validacion.data);
    return res.status(201).json(registro);
  });

  app.get('/api/precios/:consulta', async (req, res) => {
    const producto = obtenerProductoConfigurado(req.params.consulta);
    if (!producto) {
      const registro = cache.obtenerPorConsulta(req.params.consulta);
      if (registro) {
        const productoManual = {
          id: idDeConsultaManual(registro.consulta),
          nombre: registro.consulta,
          url: registro.url_consultada,
        };
        try {
          return res.json(await consultarProducto(client, productoManual, { cache }));
        } catch (error) {
          console.error(error);
          if (error instanceof ProductNotAvailableForSaleError) {
            return res.status(404).json({
              code: error.code,
              consulta: registro.consulta,
              nombre: error.nombre,
              mensaje: 'El producto no está disponible para la venta o no informa un precio.',
              dataCache: false,
              ...(error.error_actualizacion ? { error_actualizacion: error.error_actualizacion } : {}),
            });
          }
          if (error instanceof ElGranateProductError) {
            return res.status(502).json({
              error: 'No fue posible obtener la ficha de Distribuidora El Granate.',
              detalle: error.status ? `Distribuidora El Granate respondió HTTP ${error.status}.` : error.message,
              dataCache: false,
              ...(error.error_actualizacion ? { error_actualizacion: error.error_actualizacion } : {}),
            });
          }
          return res.status(502).json({ error: 'No fue posible procesar la ficha de Distribuidora El Granate.', dataCache: false });
        }
      }
      return res.status(404).json({ code: 'consulta-not-found', consulta: req.params.consulta, mensaje: 'La consulta no existe en la base de datos.' });
    }

    try {
      return res.json(await consultarProducto(client, producto, { cache }));
    } catch (error) {
      console.error(error);
      if (error instanceof ProductNotAvailableForSaleError) {
        return res.status(404).json({
          code: error.code,
          producto_id: producto.id,
          nombre: error.nombre,
          mensaje: 'El producto no está disponible para la venta o no informa un precio.',
          dataCache: false,
          ...(error.error_actualizacion ? { error_actualizacion: error.error_actualizacion } : {}),
        });
      }
      if (error instanceof ElGranateProductError) {
        return res.status(502).json({
          error: 'No fue posible obtener la ficha de Distribuidora El Granate.',
          dataCache: false,
          detalle: error.status ? `Distribuidora El Granate respondió HTTP ${error.status}.` : error.message,
          ...(error.error_actualizacion ? { error_actualizacion: error.error_actualizacion } : {}),
        });
      }
      return res.status(502).json({ error: 'No fue posible procesar la ficha de Distribuidora El Granate.' });
    }
  });

  return app;
}
