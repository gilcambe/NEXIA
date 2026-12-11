'use strict';
// F05 (10/12/2026): provar que a cotação atualiza. cotacoes_vivas guarda um ponto por dia do total (só com cotação
// nova e só quando muda) e devolve a evolução; sem cotação nova nenhum ponto é gravado. A tela mostra o selo por
// ativo e o gráfico.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const cot = require('../../netlify/functions/prumo-lib/cotacoes.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col, _d: d }; }
const yahoo = (preco) => async (url) => {
  if (/query1\.finance\.yahoo\.com\/v8\/finance\/chart\/MXRF11/.test(url)) return { ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: preco, chartPreviousClose: 10, regularMarketTime: Math.floor(Date.now() / 1000) } }] } }), text: async () => '' };
  return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
};

async function preparar(b) {
  P.deps.db = () => b; P.deps.env = {};
  b.collection('prumo_users').doc('u').collection('carteira').doc('c1').set({ ticker: 'MXRF11', tipo: 'fiis', quantidade: 100, valor: 1000, nome: 'MXRF11' });
  return (x) => P.agir('u', x);
}
const pontos = (b) => [...b._d.keys()].filter((k) => /carteira_evolucao\//.test(k));

test('F05: com cotação nova grava 1 ponto por dia e só quando o total muda', async () => {
  cot._limparIndices(); cot._cache && cot._cache.clear && cot._cache.clear();
  const b = banco(); const A = await preparar(b);
  P.deps.agora = () => new Date('2026-12-09T15:00:00Z'); P.deps.fetch = yahoo(10.5);
  let [st, r] = await A({ acao: 'cotacoes_vivas' });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(pontos(b).length, 1);
  assert.deepEqual(r.evolucao.map((x) => x.data), ['2026-12-09']);
  [, r] = await A({ acao: 'cotacoes_vivas' }); // mesmo total: não regrava
  assert.equal(pontos(b).length, 1);
  cot._cache && cot._cache.clear && cot._cache.clear();
  P.deps.agora = () => new Date('2026-12-10T15:00:00Z'); P.deps.fetch = yahoo(11);
  [, r] = await A({ acao: 'cotacoes_vivas' });
  assert.deepEqual(r.evolucao.map((x) => x.data), ['2026-12-09', '2026-12-10']);
  assert.ok(r.evolucao[1].total > r.evolucao[0].total);
});

test('F05: sem nenhuma fonte respondendo não grava ponto (não finge que atualizou)', async () => {
  cot._limparIndices(); cot._cache && cot._cache.clear && cot._cache.clear();
  const b = banco(); const A = await preparar(b);
  P.deps.agora = () => new Date('2026-12-10T15:00:00Z'); P.deps.fetch = async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => '' });
  const [st, r] = await A({ acao: 'cotacoes_vivas' });
  assert.equal(st, 200);
  assert.equal(pontos(b).length, 0);
  assert.deepEqual(r.evolucao || [], []);
});

test('F05: tela mostra selo por ativo e o gráfico; coleção nova está no apagar/exportar', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../prumo/carteira.js'), 'utf8');
  assert.match(s, /atualizado hoje/); assert.match(s, /desatualizado' \+ \(n > 0 \? ' há '/);
  assert.match(s, /id="evolucao-vivo"/); assert.match(s, /graficoEvolucao\(r\.evolucao/);
  assert.ok(require('../../netlify/functions/prumo-lib/ajuda').COLECOES.includes('carteira_evolucao'));
});
