'use strict';
// Curso em módulos: o coach vende, quem compra marca as aulas e conclui.
// Curso em módulos: o coach vende, quem compra marca as aulas e conclui.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { executar } = require('../../netlify/functions/body-coach-chat.js');
const L3 = require('../../netlify/functions/body-coach/leva3.js');
const push = require('../../netlify/functions/body-coach/push.js');

function fakeDb() {
  const dados = {};
  let n = 0;
  const lista = (p) => Object.entries(dados[p] || {}).map(([id, d]) => ({ id, data: () => d }));
  const col = (p) => ({
    doc: (id) => {
      if (id === '') throw new Error('Path must be a non-empty string'); // igual ao Firestore de verdade
      return {
      get: async () => ({ id, exists: !!(dados[p] || {})[id], data: () => (dados[p] || {})[id] }),
      set: async (v, o) => { (dados[p] ||= {})[id] = o && o.merge ? { ...((dados[p] || {})[id] || {}), ...v } : v; },
      delete: async () => { delete (dados[p] || {})[id]; },
      collection: (sub) => col(`${p}/${id}/${sub}`),
    }; },
    add: async (v) => { const id = `m${++n}`; (dados[p] ||= {})[id] = v; return { id }; },
    where: (campo, op, val) => ({ limit: () => ({ get: async () => ({ docs: lista(p).filter((d) => (op === 'array-contains' ? (d.data()[campo] || []).includes(val) : d.data()[campo] === val)) }) }) }),
    orderBy: (campo) => ({ limit: (k) => ({ get: async () => ({ docs: lista(p).sort((a, b) => String(b.data()[campo]).localeCompare(String(a.data()[campo]))).slice(0, k) }) }) }),
  });
  return { collection: col, dados };
}
const PIX = { acao: 'pix_config', tipo: 'cpf', chave: '12345678909', nome: 'Gil Coach', cidade: 'Recife', valor: 150, vencimento: 10 };
async function montar() {
  const db = fakeDb();
  const [, c] = await executar({ acao: 'perfil', papel: 'coach', nome: 'Gil' }, 'coach1', db);
  for (const [id, nome] of [['ana', 'Ana'], ['bob', 'Bob']]) { await executar({ acao: 'perfil', papel: 'aluno', nome }, id, db); await executar({ acao: 'vincular', codigo: c.perfil.codigo }, id, db); }
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Eva' }, 'eva', db); // sem coach
  await executar(PIX, 'coach1', db);
  return { db, codigo: c.perfil.codigo };
}

test('curso em módulos: venda, aulas liberadas só depois do pagamento, progresso e conclusão', async () => {
  const { db } = await montar();
  assert.equal((await executar({ acao: 'programa_salvar', tipo: 'curso', titulo: 'Glúteo em casa', preco: 97, modulos: [{ titulo: 'Base', aulas: [{ titulo: 'sem link' }] }] }, 'coach1', db))[0], 400);
  const [s, r] = await executar({ acao: 'programa_salvar', tipo: 'curso', titulo: 'Glúteo em casa', preco: 97, modulos: [
    { titulo: 'Base', aulas: [{ titulo: 'Postura', video: 'https://youtu.be/a' }, { titulo: 'Respiração', video: 'https://youtu.be/b' }] },
    { titulo: 'Treinos', aulas: [{ titulo: 'Treino 1', video: 'https://youtu.be/c' }] },
  ] }, 'coach1', db);
  assert.equal(s, 200);
  // loja pública: mostra módulos e quantas aulas, nunca os links
  const [, loja] = await require('../../netlify/functions/body-coach/negocio.js').lojaVer({ codigo: db.dados.bc_diretorio.coach1.codigo }, db);
  const item = loja.programas.find((p) => p.id === r.id);
  assert.deepEqual(item.modulos, [{ titulo: 'Base', aulas: 2 }, { titulo: 'Treinos', aulas: 1 }]);
  assert.doesNotMatch(JSON.stringify(loja), /youtu\.be/);
  // compra: antes de pagar não há aulas
  const [, c] = await executar({ acao: 'compra_criar', programa: r.id }, 'eva', db);
  let [, m] = await executar({ acao: 'compras_minhas' }, 'eva', db);
  assert.equal(m.compras[0].curso, undefined);
  assert.equal((await executar({ acao: 'curso_marcar', compra: c.compra.id, aula: '0-0' }, 'eva', db))[0], 404);
  await executar({ acao: 'compra_confirmar', id: c.compra.id, ok: true }, 'coach1', db);
  [, m] = await executar({ acao: 'compras_minhas' }, 'eva', db);
  assert.equal(m.compras[0].curso.total, 3);
  assert.equal(m.compras[0].curso.modulos[0].aulas[0].video, 'https://youtu.be/a');
  assert.equal(m.compras[0].curso.coach, 'Gil');
  // marcar aulas; só o comprador; aula inexistente recusada
  assert.equal((await executar({ acao: 'curso_marcar', compra: c.compra.id, aula: '0-0' }, 'ana', db))[0], 404);
  assert.equal((await executar({ acao: 'curso_marcar', compra: c.compra.id, aula: '9-9' }, 'eva', db))[0], 400);
  await executar({ acao: 'curso_marcar', compra: c.compra.id, aula: '0-0' }, 'eva', db);
  await executar({ acao: 'curso_marcar', compra: c.compra.id, aula: '0-1' }, 'eva', db);
  const [, fim] = await executar({ acao: 'curso_marcar', compra: c.compra.id, aula: '1-0' }, 'eva', db);
  assert.equal(fim.feitas.length, 3);
  assert.ok(fim.concluido > 0);
  [, m] = await executar({ acao: 'compras_minhas' }, 'eva', db);
  assert.ok(m.compras[0].curso.concluido > 0);
});
