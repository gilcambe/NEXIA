'use strict';
// Dono 11/12/2026: dólar e euro — cotação, exposição do patrimônio fora do real, cofres em moeda para viagem e dicas
// EDUCATIVAS (sem recomendação personalizada). O assistente responde perguntas sobre dólar/euro.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const C = require('../../netlify/functions/prumo-lib/cambio.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const awesome = async (url) => {
  if (/awesomeapi/.test(url)) return { ok: true, status: 200, json: async () => ({ USDBRL: { bid: '5.00', ask: '5.02', pctChange: '0.5', timestamp: '1797000000' }, EURBRL: { bid: '6.00', ask: '6.03', pctChange: '-0.2', timestamp: '1797000000' } }) };
  return { ok: false, status: 500, json: async () => ({}) };
};
const COT = { USD: { moeda: 'USD', compra: 5.02, venda: 5 }, EUR: { moeda: 'EUR', compra: 6.03, venda: 6 } };

test('exposição: ETF internacional, BDR e conta em dólar contam; ação brasileira e cripto não', () => {
  const e = C.exposicao({ carteira: [{ ticker: 'IVVB11', valor: 2000 }, { ticker: 'AAPL34', valor: 1000 }, { ticker: 'PETR4', valor: 6000 }, { ticker: 'HASH11', valor: 500 }], contas: [{ moeda: 'USD', saldo: 100 }, { moeda: 'BRL', saldo: 1000 }] }, COT);
  assert.equal(e.total, 2000 + 1000 + 6000 + 500 + 500 + 1000);
  assert.equal(e.exterior, 3500);
  assert.deepEqual(e.partes, { etf_exterior: 2000, bdr: 1000, contas_moeda: 500 });
  assert.equal(e.cripto, 500);
  assert.equal(e.exterior_pct, 31.8);
});

test('cofre em moeda: preço médio, quanto falta e quanto guardar por mês até a viagem', () => {
  const c = C.resumoCofre({ id: 'x', nome: 'Europa', moeda: 'EUR', meta: 3000, data_alvo: '2027-06-15', compras: [{ data: '2026-11-01', valor_moeda: 500, cotacao: 6.2 }, { data: '2026-12-01', valor_moeda: 500, cotacao: 5.8 }] }, COT, new Date('2026-12-11T12:00:00Z'));
  assert.equal(c.guardado, 1000); assert.equal(c.preco_medio, 6); assert.equal(c.pago_reais, 6000);
  assert.equal(c.falta, 2000); assert.equal(c.meses_restantes, 6);
  assert.equal(c.por_mes_moeda, 333.33); assert.equal(c.vale_hoje_reais, 6000); assert.equal(c.falta_reais_hoje, 12060);
});

test('ações: criar cofre, registrar e apagar compra, resumo com cotação e dicas com aviso educativo', async () => {
  C._limpar();
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z'); P.deps.fetch = awesome;
  const A = (x) => P.agir('u', x);
  assert.equal((await A({ acao: 'cambio_cofre_salvar', nome: 'X', moeda: 'BTC', meta: 1 }))[0], 400);
  const [s1, r1] = await A({ acao: 'cambio_cofre_salvar', nome: 'Viagem EUA', moeda: 'USD', meta: 2000, data_alvo: '2027-03-10' });
  assert.equal(s1, 200);
  assert.equal((await A({ acao: 'cambio_compra_registrar', id: r1.id, valor_moeda: 500, cotacao: 5.1, data: '2026-12-01' }))[0], 200);
  assert.equal((await A({ acao: 'cambio_compra_registrar', id: r1.id, valor_moeda: 100, cotacao: 0 }))[0], 400);
  const [st, r] = await A({ acao: 'cambio_resumo' });
  assert.equal(st, 200);
  assert.equal(r.cotacoes.USD.venda, 5); assert.equal(r.cotacoes.EUR.venda, 6);
  assert.equal(r.cofres[0].guardado, 500); assert.equal(r.cofres[0].por_mes_moeda, 500); // 1500 em 3 meses
  assert.match(r.aviso, /Não é recomendação de investimento/);
  assert.ok(r.dicas.protecao.length >= 4 && r.dicas.viagem.length >= 3);
  assert.ok(r.dicas.fatos.some((t) => /Viagem EUA/.test(t)));
  assert.ok(!JSON.stringify(r.dicas).match(/compre (o |a )?[A-Z]{4}\d/i), 'nunca manda comprar um ativo');
  assert.equal((await A({ acao: 'cambio_compra_apagar', id: r1.id, i: 0 }))[0], 200);
  assert.equal((await A({ acao: 'cambio_resumo' }))[1].cofres[0].guardado, 0);
});

test('sem nenhuma fonte de cotação: avisa, não inventa', async () => {
  C._limpar();
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z'); P.deps.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const [, r] = await P.agir('u', { acao: 'cambio_resumo' });
  assert.equal(r.sem_cotacao, true); assert.deepEqual(r.cotacoes, {});
});

test('assistente responde perguntas sobre dólar/euro com cotação e aviso', async () => {
  C._limpar();
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z'); P.deps.fetch = awesome;
  const [st, r] = await P.agir('u', { acao: 'assistente_perguntar', texto: 'Como investir em dólar para proteger meu patrimônio?' });
  assert.equal(st, 200);
  assert.match(r.resposta, /dólar R\$ 5,00/); assert.match(r.resposta, /Dólar e euro/); assert.match(r.resposta, /Não é recomendação/);
});

test('tela Dólar e euro existe, está no menu e o cofre está no apagar/exportar', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
  const t = ler('prumo/cambio.js');
  for (const a of ['cambio_resumo', 'cambio_cofre_salvar', 'cambio_compra_registrar', 'cambio_compra_apagar', 'cambio_cofre_apagar']) assert.match(t, new RegExp(`'${a}'`));
  assert.match(ler('prumo/app.js'), /'cambio'/); assert.match(ler('prumo/index.html'), /data-aba="cambio"/); assert.match(ler('prumo/patrimonio.js'), /\['cambio',/);
  assert.ok(require('../../netlify/functions/prumo-lib/ajuda').COLECOES.includes('cofres_moeda'));
});
