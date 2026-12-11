'use strict';
// F04 (10/12/2026): "Aplicar regras aos antigos" — prévia sem gravar, aplica só em "outros", nunca troca a
// categoria escolhida à mão, e desfazer volta só o que a regra mudou.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

async function preparar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  await A({ acao: 'doc_confirmar', lancamentos: [
    { data: '2026-12-01', descricao: 'Padaria do Zé', valor: 12, tipo: 'despesa', categoria: 'outros' },
    { data: '2026-12-02', descricao: 'Padaria do Zé', valor: 15, tipo: 'despesa', categoria: 'lazer' }, // escolhida à mão
    { data: '2026-12-03', descricao: 'Posto Shell', valor: 100, tipo: 'despesa', categoria: 'outros' },
  ] });
  assert.equal((await A({ acao: 'regras_salvar', texto: 'Padaria do Zé', categoria: 'alimentacao' }))[0], 200);
  return A;
}
const cats = async (A) => Object.fromEntries((await A({ acao: 'lanc_listar' }))[1].lancamentos.map((l) => [l.data, l.categoria]));

test('F04: prévia conta sem gravar; aplicar muda só o que está em outros', async () => {
  const A = await preparar();
  const [st, p] = await A({ acao: 'regras_aplicar_antigos' });
  assert.equal(st, 200);
  assert.equal(p.mudariam, 1); assert.equal(p.aplicado, false);
  assert.deepEqual(p.por_categoria, { alimentacao: 1 });
  assert.deepEqual(await cats(A), { '2026-12-01': 'outros', '2026-12-02': 'lazer', '2026-12-03': 'outros' }, 'prévia não grava');
  const [, r] = await A({ acao: 'regras_aplicar_antigos', aplicar: true });
  assert.equal(r.aplicado, true); assert.equal(r.mudariam, 1);
  assert.deepEqual(await cats(A), { '2026-12-01': 'alimentacao', '2026-12-02': 'lazer', '2026-12-03': 'outros' });
});

test('F04: desfazer volta para outros só o que a regra mudou', async () => {
  const A = await preparar();
  await A({ acao: 'regras_aplicar_antigos', aplicar: true });
  const [, d] = await A({ acao: 'regras_desfazer_aplicacao' });
  assert.equal(d.voltaram, 1);
  assert.deepEqual(await cats(A), { '2026-12-01': 'outros', '2026-12-02': 'lazer', '2026-12-03': 'outros' });
});

test('F04: se a pessoa editar a categoria depois, desfazer não mexe nela', async () => {
  const A = await preparar();
  await A({ acao: 'regras_aplicar_antigos', aplicar: true });
  const l = (await A({ acao: 'lanc_listar' }))[1].lancamentos.find((x) => x.data === '2026-12-01');
  assert.equal((await A({ acao: 'lanc_editar', id: l.id, categoria: 'compras' }))[0], 200);
  const [, d] = await A({ acao: 'regras_desfazer_aplicacao' });
  assert.equal(d.voltaram, 0);
  assert.equal((await cats(A))['2026-12-01'], 'compras');
});

test('F04: a tela Regras tem os botões ligados às ações', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../prumo/regras.js'), 'utf8');
  assert.match(s, /id="rg-antigos"/); assert.match(s, /id="rg-desfazer"/);
  assert.match(s, /chamar\('regras_aplicar_antigos', \{ aplicar: true \}\)/);
  assert.match(s, /chamar\('regras_desfazer_aplicacao'/);
});
