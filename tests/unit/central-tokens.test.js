'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHandler } = require('../../netlify/functions/central');

test('CT1. handler central tokens', async () => {
  const handler = createHandler({
    env: {},
    getGithub: () => ({}),
  });
  const event = { httpMethod: 'GET', queryStringParameters: { parte: 'tokens' }, headers: { Authorization: 'Bearer master' } };
  const res = await handler(event);
  assert.strictEqual(res.statusCode, 200);
  const data = JSON.parse(res.body);
  assert.ok(data.cache);
  assert.ok(data.semantico);
  assert.ok(data.usoHoje);
});
