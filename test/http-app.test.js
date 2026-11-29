import test from 'node:test';
import assert from 'node:assert/strict';
import { openapiSpec } from '../src/http/app.js';

test('Swagger documenta la consulta de hasta diez publicaciones', () => {
  const endpoint = openapiSpec.paths['/api/precios'].get;
  const limite = endpoint.parameters.find((parametro) => parametro.name === 'limite');

  assert.equal(openapiSpec.openapi, '3.0.3');
  assert.equal(endpoint.parameters.find((parametro) => parametro.name === 'q').required, true);
  assert.equal(limite.schema.maximum, 10);
  assert.ok(endpoint.responses[200]);
});
