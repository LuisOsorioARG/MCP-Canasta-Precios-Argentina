import test from 'node:test';
import assert from 'node:assert/strict';
import { openapiSpec } from '../src/http/app.js';

test('Swagger documenta la lista y la consulta de productos configurados', () => {
  const lista = openapiSpec.paths['/api/productos'].get;
  const endpoint = openapiSpec.paths['/api/precios/{productoId}'].get;

  assert.equal(openapiSpec.openapi, '3.0.3');
  assert.ok(lista.responses[200]);
  assert.ok(endpoint.responses[200]);
  assert.ok(endpoint.responses[404]);
  assert.equal(endpoint.parameters[0].schema.enum.length, 2);
});
