# MCP Canasta Precios Argentina

Servidor MCP en Node.js para consultar precios de productos puntuales.

## Alcance inicial

La herramienta `consultar_producto_el_granate` consulta productos preacordados de Distribuidora El Granate. Actualmente: Alpino Repostero Alta Fluidez Semiamargo 1 Kg y Confites Frutales Lentejas Chicas por 1 Kg.

Ejemplo de entrada:

```json
{ "producto_id": "alpino-repostero-semiamargo-1kg" }
```

## Requisitos

- Node.js 20 o superior.

## Instalación y ejecución

```bash
npm install
npm start
```

El servidor utiliza el transporte MCP por `stdio`; los mensajes de protocolo se escriben por salida estándar y los registros se envían a salida de error.

## Configuración de un cliente MCP

Usá una configuración equivalente a esta, ajustando la ruta a tu copia local:

```json
{
  "mcpServers": {
    "mercado-libre-precios": {
      "command": "node",
      "args": ["/ruta/al/proyecto/src/index.js"]
    }
  }
}
```

## API HTTP y Swagger UI

Para probar las consultas sin un cliente MCP, iniciá la API HTTP:

```bash
npm run http
```

Abrí [http://localhost:3000/docs](http://localhost:3000/docs). Primero usá **Try it out** en `GET /api/productos` y luego consultá uno con `GET /api/precios/{productoId}`.

También podés invocar el endpoint directamente:

```bash
curl 'http://localhost:3000/api/productos'
curl 'http://localhost:3000/api/precios/alpino-repostero-semiamargo-1kg'
```

El puerto predeterminado es `3000`; se puede cambiar con la variable de entorno `PORT`.
El proyecto incluye un archivo `.env` local con ese valor; modificá `PORT` allí y reiniciá `npm run http` para utilizar otro puerto.

## Consideración sobre la fuente pública

La ficha se interpreta a partir de sus datos estructurados públicos (`name`, `price` y `priceCurrency`). Si existe un precio mayor a cero, se devuelve `200` aunque la tienda muestre `Not Available For Sale`. Si no hay precio o es igual a cero, la consulta devuelve `404` con `code: "not-available-for-sale"`. Si la tienda cambia su HTML o no responde, la API devuelve `502`.

## Pruebas

```bash
npm test
```
