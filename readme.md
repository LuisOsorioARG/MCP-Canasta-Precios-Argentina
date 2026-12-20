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
npm run dev
```

`npm run dev` inicia la misma API que `npm run http` y la reinicia automáticamente al cambiar el código. Para desarrollar el servidor MCP por `stdio`, usá `npm run mcp:dev`.

Abrí [http://localhost:3000/docs](http://localhost:3000/docs). `GET /api/productos` lista las consultas guardadas en SQLite. Para crear o actualizar una, usá `POST /api/precios`; su clave única es el texto de `consulta`. Luego podés recuperarla con `GET /api/precios/{consulta}` (codificando el texto para una URL si tiene espacios).

Si una consulta creada manualmente todavía tiene `producto: null`, su primer `GET /api/precios/{consulta}` visita El Granate usando `url_consultada`, guarda el producto extraído y responde con `dataCache: false`. Las consultas posteriores dentro de 24 horas responden desde SQLite con `dataCache: true`.

También podés invocar el endpoint directamente:

```bash
curl 'http://localhost:3000/api/productos'
curl 'http://localhost:3000/api/precios/alpino-repostero-semiamargo-1kg'
```

El puerto predeterminado es `3000`; se puede cambiar con la variable de entorno `PORT`.
Si configuraste `PORT` en `.env`, reemplazá `3000` en los ejemplos por ese valor. Reiniciá el servidor después de cambiar el puerto.

## Caché SQLite

Las consultas se guardan en SQLite en `data/precios.sqlite`. Antes de visitar El Granate, el servicio devuelve el registro guardado si su `consultado_en` tiene hasta 24 horas de antigüedad. Para elegir otra ubicación, configurá `SQLITE_PATH`.

Si el registro venció y la actualización falla, se conserva el último precio válido y la respuesta incorpora `error_actualizacion` con el momento, mensaje y, si corresponde, estado HTTP del fallo. `consultado_en` siempre identifica la última consulta exitosa.

La respuesta incluye `dataCache`: es `true` cuando se responde directamente con el registro vigente de SQLite y `false` cuando se intentó consultar El Granate, incluso si ese intento termina devolviendo el último precio almacenado con un error de actualización.

## Consideración sobre la fuente pública

La ficha se interpreta a partir de sus datos estructurados públicos (`name`, `price` y `priceCurrency`). Si existe un precio mayor a cero, se devuelve `200` aunque la tienda muestre `Not Available For Sale`. Si no hay precio o es igual a cero, la consulta devuelve `404` con `code: "not-available-for-sale"`. Si la tienda cambia su HTML o no responde, la API devuelve `502`.

## Pruebas

```bash
npm test
```
