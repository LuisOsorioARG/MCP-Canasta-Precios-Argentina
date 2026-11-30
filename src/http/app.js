import express from 'express';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { ElGranateClient, ElGranateProductError, ProductNotAvailableForSaleError } from '../elgranate/client.js';
import { PRODUCTOS_EL_GRANATE, obtenerProductoConfigurado } from '../elgranate/catalog.js';
import { consultarProducto } from '../elgranate/service.js';

const productIds = PRODUCTOS_EL_GRANATE.map((producto) => producto.id);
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
    description: 'Consulta fichas públicas de productos preacordados. Si una ficha informa que no está a la venta o no muestra precio, responde 404 con code not-available-for-sale.',
  },
  paths: {
    '/api/productos': {
      get: {
        summary: 'Lista los productos configurados para consulta',
        responses: { 200: { description: 'Catálogo de productos habilitados.' } },
      },
    },
    '/api/precios/{productoId}': {
      get: {
        summary: 'Obtiene el precio de un producto configurado',
        parameters: [{
          name: 'productoId', in: 'path', required: true,
          description: 'Elegí un identificador de la lista GET /api/productos.',
          schema: { type: 'string', enum: productIds },
        }],
        responses: {
          200: { description: 'Datos actuales de la ficha pública.', content: { 'application/json': { schema: { type: 'object', properties: { consulta: { type: 'string' }, fuente: { type: 'string' }, url_consultada: { type: 'string', format: 'uri' }, consultado_en: { type: 'string', format: 'date-time' }, producto: productoSchema } } } } },
          404: { description: 'El producto no está configurado o no está disponible para la venta.', content: { 'application/json': { schema: { type: 'object', properties: { code: { type: 'string', example: 'not-available-for-sale' }, producto_id: { type: 'string' }, nombre: { type: 'string' }, mensaje: { type: 'string' } } } } } },
          502: { description: 'No fue posible obtener o interpretar la ficha del producto.' },
        },
      },
    },
  },
};

export const openapiSpec = swaggerJsdoc({ definition: openapiDefinition, apis: [] });

export function crearApp({ client = new ElGranateClient() } = {}) {
  const app = express();
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec, { explorer: true }));

  app.get('/api/productos', (_req, res) => res.json({ productos: PRODUCTOS_EL_GRANATE }));

  app.get('/api/precios/:productoId', async (req, res) => {
    const producto = obtenerProductoConfigurado(req.params.productoId);
    if (!producto) {
      return res.status(404).json({ code: 'product-not-found', producto_id: req.params.productoId, mensaje: 'El producto no está configurado.' });
    }

    try {
      return res.json(await consultarProducto(client, producto));
    } catch (error) {
      console.error(error);
      if (error instanceof ProductNotAvailableForSaleError) {
        return res.status(404).json({
          code: error.code,
          producto_id: producto.id,
          nombre: error.nombre,
          mensaje: 'El producto no está disponible para la venta o no informa un precio.',
        });
      }
      if (error instanceof ElGranateProductError) {
        return res.status(502).json({
          error: 'No fue posible obtener la ficha de Distribuidora El Granate.',
          detalle: error.status ? `Distribuidora El Granate respondió HTTP ${error.status}.` : error.message,
        });
      }
      return res.status(502).json({ error: 'No fue posible procesar la ficha de Distribuidora El Granate.' });
    }
  });

  return app;
}
