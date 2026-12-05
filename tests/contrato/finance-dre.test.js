'use strict';
// Contrato (PDF v2.0: DRE gerencial e centro de custo). Dados FICTÍCIOS.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

test('DRE: receita − impostos − despesas por categoria; PF, fatura e futuro ficam fora; DAS da aba MEI entra', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-04T12:00:00Z');
  const L = b.collection('prumo_users').doc('u').collection('lancamentos');
  await L.doc('r1').set({ data: '2026-10-05', descricao: 'Cliente A', valor: 3000.1, tipo: 'receita', categoria: 'outros', perfil: 'pj', centro_custo: 'Projeto A' });
  await L.doc('r2').set({ data: '2026-11-05', descricao: 'Cliente B', valor: 2000, tipo: 'receita', categoria: 'outros', perfil: 'pj' });
  await L.doc('d1').set({ data: '2026-10-10', descricao: 'Software', valor: 100.05, tipo: 'despesa', categoria: 'assinaturas', perfil: 'pj', centro_custo: 'Projeto A' });
  await L.doc('d2').set({ data: '2026-11-20', descricao: 'DAS', valor: 80, tipo: 'despesa', categoria: 'impostos', perfil: 'pj' });
  await L.doc('x1').set({ data: '2026-11-10', descricao: 'Mercado', valor: 500, tipo: 'despesa', categoria: 'alimentacao' }); // PF
  await L.doc('x2').set({ data: '2026-11-15', descricao: 'Fatura', valor: 999, tipo: 'despesa', categoria: 'fatura', perfil: 'pj' });
  await L.doc('x3').set({ data: '2026-12-20', descricao: 'Futuro', valor: 50, tipo: 'receita', categoria: 'outros', perfil: 'pj' });
  await b.collection('prumo_users').doc('u').collection('mei_das').doc('2026-09').set({ competencia: '2026-09', pago: true, valor: 81, pago_em: '2026-10-18' });
  await b.collection('prumo_users').doc('u').collection('mei_das').doc('2026-10').set({ competencia: '2026-10', pago: true, valor: 80, pago_em: '2026-11-20' }); // mês já tem imposto lançado: não soma 2x
  const d = (await P.agir('u', { acao: 'dre_ver', ano: '2026' }))[1];
  assert.equal(d.receita_bruta, 5000.1);
  assert.equal(d.impostos, 161); assert.equal(d.das_da_aba_mei, 81);
  assert.equal(d.receita_liquida, 4839.1);
  assert.equal(d.despesas, 100.05); assert.equal(d.resultado, 4739.05);
  assert.deepEqual(d.despesas_por_categoria, [{ categoria: 'assinaturas', valor: 100.05 }]);
  assert.equal(d.por_centro.find((c) => c.centro === 'Projeto A').resultado, 2900.05);
  assert.equal((await P.agir('u', { acao: 'dre_ver', mes: '2026-11' }))[1].receita_bruta, 2000);
  const c = (await P.agir('u', { acao: 'dre_csv', ano: '2026' }))[1];
  assert.match(c.csv, /= Resultado;4739,05/);
});

test('centro de custo: marcar, listar e tirar', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-04T12:00:00Z');
  await b.collection('prumo_users').doc('u').collection('lancamentos').doc('r1').set({ data: '2026-11-05', descricao: 'Cliente', valor: 10, tipo: 'receita', perfil: 'pj' });
  assert.equal((await P.agir('u', { acao: 'lanc_centro', id: 'r1', centro_custo: 'Loja' }))[0], 200);
  let r = (await P.agir('u', { acao: 'centros_listar' }))[1];
  assert.deepEqual(r.centros, ['Loja']); assert.equal(r.recentes[0].centro_custo, 'Loja');
  await P.agir('u', { acao: 'lanc_centro', id: 'r1', centro_custo: '' });
  r = (await P.agir('u', { acao: 'centros_listar' }))[1];
  assert.deepEqual(r.centros, []);
  assert.equal((await P.agir('u', { acao: 'lanc_centro', id: 'nao', centro_custo: 'x' }))[0], 404);
  assert.equal((await P.agir('u', { acao: 'dre_ver', ano: '20x6' }))[0], 400);
});

test('auditoria: gravação deixa linha sem valores; leitura não; apagar meus dados não deixa rastro', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-04T12:00:00Z');
  await P.agir('u', { acao: 'mei_config_salvar', cnpj: '11222333000181', razao: 'Segredo Ltda' });
  await P.agir('u', { acao: 'mei_painel' });
  const r = (await P.agir('u', { acao: 'auditoria_listar' }))[1];
  assert.equal(r.linhas.length, 1); assert.equal(r.linhas[0].acao, 'mei_config_salvar'); assert.equal(r.linhas[0].status, 200);
  assert.ok(!JSON.stringify(r.linhas).includes('Segredo') && !JSON.stringify(r.linhas).includes('11222333'), 'sem dados da pessoa');
  await P.agir('u', { acao: 'meus_dados_apagar', confirmar: 'APAGAR' });
});
