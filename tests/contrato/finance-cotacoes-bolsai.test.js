// Contrato: Kernex Finance, bolsai como PRIMEIRA fonte de cotação, com Brapi de fallback.
// bolsai REST: https://api.usebolsai.com/api/v1, header X-API-Key, plano grátis 200 req/dia, sem cartão.
// Ações: GET /stocks/{TICKER}/quote (close = preço, trade_date = data). FII (ticker terminado em 11):
// GET /fiis/{TICKER}. Sem BOLSAI_API_KEY a fonte é pulada em silêncio. 429/500 cai para Yahoo → Brapi → Google.
// Nenhum teste bate na API real: fetch é sempre stub.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cotar, FONTES, _cache } = require('../../netlify/functions/prumo-lib/cotacoes');

const T = new Date('2026-12-10T17:00:00.000Z'); // quinta, 14h em Brasília (pregão aberto)
const KEY = 'chave-falsa-de-teste';
const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
const erro = (status) => ({ ok: false, status, json: async () => ({}), text: async () => '' });

test('ordem das fontes: bolsai é a primeira, depois Yahoo → Brapi → Google', () => {
  assert.deepEqual(Object.keys(FONTES), ['bolsai', 'yahoo', 'brapi', 'google']);
});

test('com chave, a bolsai é chamada primeiro e o preço dela é usado (ação)', async () => {
  _cache.clear();
  const pedidos = [];
  const fetch = async (url, opts) => {
    pedidos.push({ url: String(url), chave: opts && opts.headers && opts.headers['X-API-Key'] });
    if (/api\.usebolsai\.com\/api\/v1\/stocks\/PETR4\/quote/.test(url)) {
      return ok({ ticker: 'PETR4', close: 35.42, volume: 123456, trade_date: '2026-12-10' });
    }
    return erro(404);
  };
  const c = await cotar('PETR4', { fetch, agora: T, env: { BOLSAI_API_KEY: KEY } });
  assert.equal(pedidos[0].url, 'https://api.usebolsai.com/api/v1/stocks/PETR4/quote', 'a primeira chamada tem que ser a bolsai');
  assert.equal(pedidos[0].chave, KEY, 'a chave vai no header X-API-Key');
  assert.equal(pedidos.length, 1, 'com a bolsai respondendo, nenhuma outra fonte é chamada');
  assert.equal(c.preco, 35.42);
  assert.equal(c.fonte, 'bolsai');
  assert.equal(c.variacao_dia_pct, null, 'a bolsai não devolve fechamento anterior: variação fica null');
  assert.equal(c.data_hora, '2026-12-10T00:00:00.000Z', 'trade_date vira data_hora');
  assert.equal(c.desatualizada, false);
});

test('bolsai 429 → cai para o preço do Brapi, sem repetir a bolsai', async () => {
  _cache.clear();
  const pedidos = [];
  const fetch = async (url) => {
    pedidos.push(String(url));
    if (/api\.usebolsai\.com/.test(url)) return erro(429);
    if (/finance\.yahoo\.com/.test(url)) return erro(404);
    if (/brapi\.dev\/api\/quote\/PETR4/.test(url)) {
      return ok({ results: [{ regularMarketPrice: 35.10, regularMarketPreviousClose: 34.5, regularMarketTime: '2026-12-10T17:00:00.000Z' }] });
    }
    return erro(404);
  };
  const c = await cotar('PETR4', { fetch, agora: T, env: { BOLSAI_API_KEY: KEY } });
  assert.equal(pedidos.filter((u) => /usebolsai/.test(u)).length, 1, '429 não pode virar loop: a bolsai é chamada uma só vez');
  assert.equal(c.preco, 35.10, 'caiu para o Brapi');
  assert.equal(c.fonte, 'brapi');
});

test('bolsai 500 → cai para o preço do Brapi', async () => {
  _cache.clear();
  const pedidos = [];
  const fetch = async (url) => {
    pedidos.push(String(url));
    if (/api\.usebolsai\.com/.test(url)) return erro(500);
    if (/finance\.yahoo\.com/.test(url)) return erro(404);
    if (/brapi\.dev\/api\/quote\/VALE3/.test(url)) {
      return ok({ results: [{ regularMarketPrice: 62.8, regularMarketPreviousClose: 62.0, regularMarketTime: '2026-12-10T17:00:00.000Z' }] });
    }
    return erro(404);
  };
  const c = await cotar('VALE3', { fetch, agora: T, env: { BOLSAI_API_KEY: KEY } });
  assert.equal(c.preco, 62.8);
  assert.equal(c.fonte, 'brapi');
});

test('sem chave, a bolsai não é chamada e o comportamento antigo não muda', async () => {
  _cache.clear();
  const pedidos = [];
  const fetch = async (url) => {
    pedidos.push(String(url));
    if (/finance\.yahoo\.com\/v8\/finance\/chart\/PETR4\.SA\?range=1d/.test(url)) {
      return ok({ chart: { result: [{ meta: { regularMarketPrice: 35.4, chartPreviousClose: 35.0, regularMarketTime: Date.parse(T) / 1000 } }] } });
    }
    return erro(404);
  };
  const c = await cotar('PETR4', { fetch, agora: T, env: {} });
  assert.ok(!pedidos.some((u) => /usebolsai/.test(u)), 'sem BOLSAI_API_KEY, nenhuma chamada à bolsai');
  assert.equal(c.preco, 35.4);
  assert.equal(c.fonte, 'yahoo', 'segue a ordem antiga Yahoo → Brapi → Google');
});

test('FII (ticker terminado em 11) usa /fiis/ em vez de /stocks/', async () => {
  _cache.clear();
  const pedidos = [];
  const fetch = async (url) => {
    pedidos.push(String(url));
    if (/api\.usebolsai\.com\/api\/v1\/fiis\/MXRF11/.test(url)) {
      return ok({ ticker: 'MXRF11', close: 8.61, volume: 98765, trade_date: '2026-12-10' });
    }
    return erro(404);
  };
  const c = await cotar('MXRF11', { fetch, agora: T, env: { BOLSAI_API_KEY: KEY } });
  assert.equal(pedidos[0], 'https://api.usebolsai.com/api/v1/fiis/MXRF11');
  assert.ok(!pedidos.some((u) => /\/stocks\//.test(u)), 'FII não chama /stocks/');
  assert.equal(c.preco, 8.61);
  assert.equal(c.fonte, 'bolsai');
});
