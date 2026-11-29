const assert = require('node:assert');
const { createHandler } = require('../../netlify/functions/central');

async function testarTokens() {
  const env = { NEXIA_D1_TOKEN: 'fake', NEXIA_D1_ACCOUNT_ID: 'fake' };
  const mockDb = {}; 
  const deps = {
    env,
    getDb: () => mockDb,
    getMw: () => ({ verifyBearerToken: async () => ({ ok: true, role: 'master' }) }),
  };

  const handler = createHandler(deps);
  const event = {
    httpMethod: 'GET',
    queryStringParameters: { parte: 'tokens' },
    headers: { Authorization: 'Bearer fake' }
  };

  const response = await handler(event);
  assert.strictEqual(response.statusCode, 200, 'Status deve ser 200');
  
  const body = JSON.parse(response.body);
  console.log('Resposta de Tokens:', body);
  
  assert.ok('cache' in body, 'Deve ter cache');
  assert.ok('semantico' in body, 'Deve ter semantico');
  assert.ok('usoHoje' in body, 'Deve ter usoHoje');
  
  console.log('Teste de Tokens passou!');
}

testarTokens().catch(err => {
  console.error('Erro no teste:', err);
  process.exit(1);
});
