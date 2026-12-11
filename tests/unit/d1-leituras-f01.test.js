'use strict';
// F01 (10/12/2026): o D1 grátis chegou a 87% do limite diário de leituras. Medido com `wrangler d1 insights`:
// quase tudo era `SELECT * FROM docs WHERE col = ? AND parent = ?` lendo as ~231 tarefas_locais a cada pergunta
// dos PCs (GET /api/nexia/maquinas/tarefa). Agora só as pendentes são lidas, com índice.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createD1Driver } = require('../../lib/firebase-lite/d1-backend');
const { createMaquinas } = require('../../nexia-ai/maquinas');

function driverFalso() {
  const chamadas = [];
  const fetchImpl = async (url, init) => {
    const body = init && init.body ? JSON.parse(init.body) : {};
    chamadas.push(body);
    if (/\/d1\/database\?name=/.test(url)) return { ok: true, json: async () => ({ success: true, result: [{ name: 'nexia-cortex', uuid: 'db1' }] }) };
    return { ok: true, json: async () => ({ success: true, result: [{ results: [] }] }) };
  };
  return { chamadas, driver: createD1Driver({ token: 't', accountId: 'a', fetchImpl }) };
}

test('F01: tarefa dos PCs pede ao D1 só as pendentes (WHERE com índice), não a coleção inteira', async () => {
  const { chamadas, driver } = driverFalso();
  const m = createMaquinas({ env: {}, driver });
  assert.equal(await m.pegarTarefa('pc3'), null);
  const sqls = chamadas.map((c) => c.sql || '').filter(Boolean);
  assert.ok(sqls.some((s) => /CREATE INDEX IF NOT EXISTS docs_eqb_status ON docs \(col, json_extract\(fields, '\$\.status'\)\)/.test(s)), 'cria o índice');
  const sel = chamadas.find((c) => /^SELECT \* FROM docs WHERE col = \?/.test(c.sql || ''));
  assert.match(sel.sql, /json_extract\(fields, '\$\.status'\) = \?/);
  assert.deepEqual(sel.params, ['tarefas_locais', '', 'pendente']);
});

test('F01: o índice só é criado uma vez por instância', async () => {
  const { chamadas, driver } = driverFalso();
  const m = createMaquinas({ env: {}, driver });
  await m.pegarTarefa('pc3'); await m.pegarTarefa('pc3'); await m.pegarTarefa('pc2');
  assert.equal(chamadas.filter((c) => /CREATE INDEX IF NOT EXISTS docs_eqb_status/.test(c.sql || '')).length, 1);
});

test('F01: filtro antigo (envelope do Firestore) continua igual e campo inválido é recusado', async () => {
  const { chamadas, driver } = driverFalso();
  await driver.list('', 'x', false, [{ campo: 'tipo', valor: 'a' }]);
  assert.ok(chamadas.some((c) => /json_extract\(fields, '\$\.tipo\.stringValue'\) = \?/.test(c.sql || '')));
  await assert.rejects(() => driver.list('', 'x', false, [{ campo: "a') OR 1=1 --", valor: 'a', bruto: true }]));
});

test('F01: com o driver em memória a tarefa pendente continua sendo entregue (e a feita não)', async () => {
  const docs = new Map();
  const driver = {
    async list(parent, col) { return [...docs].filter(([p]) => p.startsWith(col + '/')).map(([path, d]) => ({ path, ...d })); },
    async get(paths) { const r = new Map(); for (const p of paths) if (docs.has(p)) r.set(p, { path: p, ...docs.get(p) }); return r; },
    async apply(ops) { for (const o of ops) docs.set(o.path, { fields: o.fields, create_time: o.create_time, update_time: o.update_time }); },
  };
  const m = createMaquinas({ env: {}, driver });
  await driver.apply([{ path: 'tarefas_locais/t0', fields: { status: 'feito' }, create_time: '2026-12-01' }]);
  const id = await m.criarTarefa({ mensagens: [{ role: 'user', content: 'oi' }] });
  const t = await m.pegarTarefa('pc3');
  assert.equal(t.id, id);
  assert.equal(t.status, 'rodando');
  assert.equal(await m.pegarTarefa('pc3'), null);
});
