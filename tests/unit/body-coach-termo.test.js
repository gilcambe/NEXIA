'use strict';
// Termo de responsabilidade: coach escreve, aluno aceita com nome completo, nova versão pede novo aceite.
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

test('coach liga o termo, aluno aceita com nome completo, mudança pede novo aceite', async () => {
  const db = await montar();
  assert.equal((await executar({ acao: 'termo_meu' }, 'ana', db))[1].termo, null); // coach ainda não ligou
  const [, v] = await executar({ acao: 'termo_ver' }, 'coach1', db);
  assert.equal(v.modelo, true);
  assert.equal((await executar({ acao: 'termo_salvar', texto: 'curto' }, 'coach1', db))[0], 400);
  const [, s1] = await executar({ acao: 'termo_salvar', texto: v.texto }, 'coach1', db);
  const [, m] = await executar({ acao: 'termo_meu' }, 'ana', db);
  assert.equal(m.aceito, false);
  assert.equal(m.termo.versao, s1.versao);
  assert.equal((await executar({ acao: 'termo_aceitar', nome: 'Ana', versao: s1.versao }, 'ana', db))[0], 400); // só o primeiro nome
  assert.equal((await executar({ acao: 'termo_aceitar', nome: 'Ana Souza', versao: 'velha' }, 'ana', db))[0], 409);
  assert.equal((await executar({ acao: 'termo_aceitar', nome: 'Ana Souza', versao: s1.versao, aparelho: 'Android' }, 'ana', db))[0], 200);
  let [, p] = await executar({ acao: 'termo_painel' }, 'coach1', db);
  assert.deepEqual(p.alunos.map((a) => [a.nome, a.situacao]), [['Bob', 'pendente'], ['Ana', 'aceito']]);
  assert.equal(p.alunos[1].aceite.nome, 'Ana Souza');
  assert.equal(p.alunos[1].aceite.texto, v.texto); // guarda o texto exato aceito
  // coach muda o texto: a Ana precisa aceitar de novo
  const [, s2] = await executar({ acao: 'termo_salvar', texto: `${v.texto}\n8. Nova cláusula.` }, 'coach1', db);
  assert.equal(s2.mudou, true);
  assert.equal((await executar({ acao: 'termo_meu' }, 'ana', db))[1].aceito, false);
  [, p] = await executar({ acao: 'termo_painel' }, 'coach1', db);
  assert.equal(p.alunos.find((a) => a.nome === 'Ana').situacao, 'versao_antiga');
  assert.equal((await executar({ acao: 'termo_painel' }, 'ana', db))[0], 403);
});
