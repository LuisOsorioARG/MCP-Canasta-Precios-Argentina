import 'dotenv/config';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import axios from 'axios';
import { z } from 'zod';
import { MercadoLibreClient, MercadoLibreConfigurationError } from './mercadolibre/client.js';
import { buscarPreciosProducto } from './mercadolibre/service.js';

const server = new McpServer({ name: 'mcp-canasta-precios-argentina', version: '0.1.0' });
const mercadoLibreClient = new MercadoLibreClient();

server.registerTool(
  'buscar_precios_producto',
  {
    title: 'Buscar precios de un producto',
    description: 'Busca en Mercado Libre Argentina y devuelve las primeras hasta 10 publicaciones, en el orden recibido, con nombre y precio.',
    inputSchema: z.object({
      consulta: z.string().trim().min(1).max(200).describe('Producto a buscar. Ejemplo: chocolate cobertura 1 kg.'),
      limite: z.number().int().min(1).max(10).default(10).describe('Cantidad de publicaciones iniciales a devolver; máximo 10.'),
    }),
  },
  async ({ consulta, limite }) => {
    try {
      const resultado = await buscarPreciosProducto(mercadoLibreClient, { consulta, limite });
      return {
        content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }],
        structuredContent: resultado,
      };
    } catch (error) {
      if (error instanceof MercadoLibreConfigurationError) {
        return {
          content: [{ type: 'text', text: 'Falta MELI_ACCESS_TOKEN. Copiá .env.example como .env y configurá un access token OAuth de Mercado Libre.' }],
          isError: true,
        };
      }
      const detalle = axios.isAxiosError(error)
        ? `Mercado Libre no respondió correctamente (${error.response?.status ?? error.code ?? 'error de red'}).`
        : 'Ocurrió un error inesperado al consultar Mercado Libre.';
      console.error(error);
      return { content: [{ type: 'text', text: detalle }], isError: true };
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('MCP de precios de Mercado Libre iniciado por stdio.');
