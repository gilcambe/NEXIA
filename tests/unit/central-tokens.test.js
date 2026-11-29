import { test, expect } from 'node:test';
import { central } from '../../netlify/functions/central.js';

test('central handler retorna tokens', async () => {
  const req = { query: { parte: 'tokens' } };
  const res = await central(req);
  
  expect(res.body.cache).toBeDefined();
  expect(res.body.semantico).toBeDefined();
  expect(res.body.usoHoje).toBeDefined();
});
