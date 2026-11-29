# MCP Canasta Precios Argentina

Servidor MCP en Node.js para consultar las primeras publicaciones de una búsqueda en Mercado Libre Argentina.

## Alcance inicial

La herramienta `buscar_precios_producto` consulta la API pública de Mercado Libre en el sitio `MLA` y devuelve, en el mismo orden recibido, hasta las primeras 10 publicaciones. Cada publicación incluye nombre, precio, moneda, URL e ID.

Ejemplo de entrada:

```json
{
  "consulta": "chocolate cobertura 1 kg",
  "limite": 10
}
```

## Requisitos

- Node.js 20 o superior.

## Instalación y ejecución

```bash
npm install
cp .env.example .env
npm start
```

Editá `.env` y reemplazá el valor de `MELI_ACCESS_TOKEN` por un access token OAuth de una aplicación de Mercado Libre. El archivo `.env` está ignorado por Git y no debe compartirse.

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
MELI_ACCESS_TOKEN=tu_token npm run http
```

También podés guardar el token en `.env` (recomendado) y simplemente ejecutar `npm run http`.

Abrí [http://localhost:3000/docs](http://localhost:3000/docs) y usá **Try it out** en `GET /api/precios`.

También podés invocar el endpoint directamente:

```bash
curl 'http://localhost:3000/api/precios?q=chocolate%20cobertura%201%20kg&limite=10'
```

El puerto predeterminado es `3000`; se puede cambiar con la variable de entorno `PORT`.

## Pruebas

```bash
npm test
```
