import express from 'express';
import axios from 'axios';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { MercadoLibreClient, MercadoLibreConfigurationError } from '../mercadolibre/client.js';
import { buscarPreciosProducto } from '../mercadolibre/service.js';

const openapiDefinition = {
  openapi: '3.0.3',
  info: {
    title: 'API de precios de Mercado Libre Argentina',
    version: '0.1.0',
    description: 'Consulta las primeras hasta 10 publicaciones de Mercado Libre Argentina para un producto.',
  },
  paths: {
    '/api/precios': {
      get: {
        summary: 'Busca precios de un producto',
        parameters: [
          {
            name: 'q',
            in: 'query',
            required: true,
            description: 'Texto a buscar. Ejemplo: chocolate cobertura 1 kg.',
            schema: { type: 'string', minLength: 1, maxLength: 200 },
          },
          {
            name: 'limite',
            in: 'query',
            required: false,
            description: 'Cantidad de publicaciones iniciales a devolver (1 a 10).',
            schema: { type: 'integer', minimum: 1, maximum: 10, default: 10 },
          },
        ],
        responses: {
          200: {
            description: 'Primeras publicaciones en el orden devuelto por Mercado Libre.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    consulta: { type: 'string' },
                    sitio: { type: 'string', example: 'MLA' },
                    cantidad_encontrada: { type: 'integer', example: 10 },
                    total_coincidencias: { type: 'integer' },
                    consultado_en: { type: 'string', format: 'date-time' },
                    productos: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          posicion: { type: 'integer', example: 1 },
                          nombre: { type: 'string' },
                          precio: { type: 'number', example: 12500 },
                          moneda: { type: 'string', example: 'ARS' },
                          url: { type: 'string', format: 'uri' },
                          id_publicacion: { type: 'string', example: 'MLA123456789' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          400: { description: 'Parámetros inválidos.' },
          502: { description: 'Mercado Libre no pudo responder la consulta.' },
        },
      },
    },
  },
};

export const openapiSpec = swaggerJsdoc({ definition: openapiDefinition, apis: [] });

export function crearApp({ client = new MercadoLibreClient() } = {}) {
  const app = express();
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec, { explorer: true }));

  app.get('/api/precios', async (req, res) => {
    const consulta = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limite = req.query.limite === undefined ? 10 : Number(req.query.limite);

    if (!consulta || consulta.length > 200) {
      return res.status(400).json({ error: 'El parámetro q es obligatorio y debe tener entre 1 y 200 caracteres.' });
    }
    if (!Number.isInteger(limite) || limite < 1 || limite > 10) {
      return res.status(400).json({ error: 'El parámetro limite debe ser un entero entre 1 y 10.' });
    }

    try {
      const resultado = await buscarPreciosProducto(client, { consulta, limite });
      return res.json(resultado);
    } catch (error) {
      console.error(error);
      if (error instanceof MercadoLibreConfigurationError) {
        return res.status(503).json({
          error: 'Falta configurar el acceso a Mercado Libre.',
          detalle: 'Definí MELI_ACCESS_TOKEN en el archivo .env y reiniciá el servidor.',
        });
      }
      const estado = axios.isAxiosError(error) ? error.response?.status : undefined;
      return res.status(502).json({
        error: 'No fue posible obtener precios de Mercado Libre.',
        detalle: estado ? `Mercado Libre respondió HTTP ${estado}.` : 'Error de red o tiempo de espera agotado.',
      });
    }
  });

  return app;
}
