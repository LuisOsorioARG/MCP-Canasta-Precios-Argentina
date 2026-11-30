import 'dotenv/config';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { ElGranateClient, ElGranateProductError, ProductNotAvailableForSaleError } from './elgranate/client.js';
import { PRODUCTOS_EL_GRANATE, obtenerProductoConfigurado } from './elgranate/catalog.js';
import { consultarProducto } from './elgranate/service.js';
import { ProductosCacheSqlite } from './cache/productos-cache.js';

const server = new McpServer({ name: 'mcp-canasta-precios-argentina', version: '0.1.0' });
const elGranateClient = new ElGranateClient();
const cache = new ProductosCacheSqlite();

server.registerTool(
  'consultar_producto_el_granate',
  {
    title: 'Consultar precio de un producto de El Granate',
    description: 'Consulta uno de los productos preacordados de Distribuidora El Granate.',
    inputSchema: z.object({
      producto_id: z.enum(PRODUCTOS_EL_GRANATE.map((producto) => producto.id)).describe('Identificador del producto configurado.'),
    }),
  },
  async ({ producto_id }) => {
    try {
      const producto = obtenerProductoConfigurado(producto_id);
      const resultado = await consultarProducto(elGranateClient, producto, { cache });
      return {
        content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }],
        structuredContent: resultado,
      };
    } catch (error) {
      if (error instanceof ProductNotAvailableForSaleError) {
        const respuesta = {
          code: error.code,
          status: 404,
          producto_id,
          nombre: error.nombre,
          dataCache: false,
          ...(error.error_actualizacion ? { error_actualizacion: error.error_actualizacion } : {}),
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(respuesta) }],
          structuredContent: respuesta,
          isError: true,
        };
      }
      if (error instanceof ElGranateProductError) {
        const respuesta = {
          error: 'No fue posible consultar la ficha de Distribuidora El Granate.',
          dataCache: false,
          ...(error.error_actualizacion ? { error_actualizacion: error.error_actualizacion } : {}),
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(respuesta) }],
          structuredContent: respuesta,
          isError: true,
        };
      }
      console.error(error);
      return { content: [{ type: 'text', text: 'Ocurrió un error inesperado al consultar la ficha de Distribuidora El Granate.' }], isError: true };
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('MCP de precios de Distribuidora El Granate iniciado por stdio.');
