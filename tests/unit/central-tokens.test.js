const { test } = require('node:test');
const assert = require('node:assert');
const { createHandler } = require('../../netlify/functions/central.js');

test('central handler retorna tokens', async () => {
  const handler = createHandler({ 
    getMw: () => ({ verifyBearerToken: async () => ({ ok: true, role: 'master' }) }) 
  });
  const event = { httpMethod: 'GET', queryStringParameters: { parte: 'tokens' } };
  const res = await handler(event);
  const body = JSON.parse(res.body);
  
  assert.ok(body.cache !== undefined);
  assert.ok(body.semantico !== undefined);
  assert.ok(body.usoHoje !== undefined);
});
