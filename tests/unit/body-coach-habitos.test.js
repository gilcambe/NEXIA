'use strict';
// Hábitos do coach: definir, marcar, adesão; ninguém vê os de outro aluno.
const test = require('node:test');
const assert = require('node:assert/strict');
const { executar } = require('../../netlify/functions/body-coach-chat.js');


function fakeDb() {
  const dados = {};
  let n = 0;
  const lista = (p) => Object.entries(dados[p] || {}).map(([id, d]) => ({ id, data: () => d }));
  const col = (p) => ({
    doc: (id) => {
      if (id === '') throw new Error('Path must be a non-empty string');
      return {
        get: async () => ({ id, exists: !!(dados[p] || {})[id], data: () => (dados[p] || {})[id] }),
        set: async (v, o) => { (dados[p] ||= {})[id] = o && o.merge ? { ...((dados[p] || {})[id] || {}), ...v } : v; },
        delete: async () => { delete (dados[p] || {})[id]; },
        collection: (sub) => col(`${p}/${id}/${sub}`),
      };
    },
    add: async (v) => { const id = `m${++n}`; (dados[p] ||= {})[id] = v; return { id }; },
    where: (campo, op, val) => ({ limit: () => ({ get: async () => ({ docs: lista(p).filter((d) => d.data()[campo] === val) }) }) }),
    orderBy: (campo) => ({ limit: (k) => ({ get: async () => ({ docs: lista(p).slice(0, k) }) }) }),
  });
  return { collection: col, dados };
}
const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const diaDe = (d) => new Date(`${d}T12:00:00Z`).getUTCDay();
const mais = (d, k) => new Date(Date.parse(`${d}T12:00:00Z`) + k * 86400000).toISOString().slice(0, 10);

async function montar() {
  const db = fakeDb();
  const [, c] = await executar({ acao: 'perfil', papel: 'coach', nome: 'Gil' }, 'coach1', db);
  for (const [id, nome] of [['ana', 'Ana'], ['bob', 'Bob']]) { await executar({ acao: 'perfil', papel: 'aluno', nome }, id, db); await executar({ acao: 'vincular', codigo: c.perfil.codigo }, id, db); }
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Eva' }, 'eva', db); // sem coach
  return db;
}
test('coach define hábitos, aluno marca hoje, coach vê adesão', async () => {
  const db = await montar();
  assert.equal((await executar({ acao: 'habitos_definir', aluno: 'eva', metas: [{ nome: 'Água' }] }, 'coach1', db))[0], 403); // não é aluna dele
  const [s, d] = await executar({ acao: 'habitos_definir', aluno: 'ana', metas: [{ nome: 'Beber 3 L de água', icone: 'agua' }, { nome: '8 mil passos', icone: 'passos' }, { nome: '' }] }, 'coach1', db);
  assert.equal(s, 200);
  assert.equal(d.metas.length, 2);
  const [, m] = await executar({ acao: 'habitos_meus' }, 'ana', db);
  assert.equal(m.metas.length, 2);
  assert.deepEqual(m.hoje, []);
  const [, k] = await executar({ acao: 'habito_marcar', id: d.metas[0].id }, 'ana', db);
  assert.deepEqual(k.hoje, [d.metas[0].id]);
  assert.equal((await executar({ acao: 'habito_marcar', id: 'xxx' }, 'ana', db))[0], 404);
  const [, v] = await executar({ acao: 'habitos_do_aluno', aluno: 'ana' }, 'coach1', db);
  assert.equal(v.adesao7, Math.round((1 / (2 * 7)) * 100));
  assert.equal(v.ultimos.length, 7);
  assert.equal(v.ultimos[6].feitos, 1);
  // desmarcar
  const [, z] = await executar({ acao: 'habito_marcar', id: d.metas[0].id, feito: false }, 'ana', db);
  assert.deepEqual(z.hoje, []);
  // bob não vê os hábitos da ana; aluno não define
  assert.deepEqual((await executar({ acao: 'habitos_meus' }, 'bob', db))[1].metas, []);
  assert.equal((await executar({ acao: 'habitos_definir', aluno: 'ana', metas: [] }, 'bob', db))[0], 403);
});
