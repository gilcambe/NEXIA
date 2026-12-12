'use strict';
// Check-in semanal: perguntas do coach, resposta do aluno, painel e histórico.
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
const { semanaDe } = require('../../netlify/functions/body-coach/checkin.js');

test('semana começa na segunda', () => {
  assert.equal(semanaDe('2026-12-13'), '2026-12-07'); // domingo
  assert.equal(semanaDe('2026-12-14'), '2026-12-14'); // segunda
});

test('coach liga o check-in, aluno responde uma vez por semana, coach vê painel e histórico', async () => {
  const db = await montar();
  // antes de ligar: aluno não vê nada; coach vê o modelo padrão
  assert.deepEqual((await executar({ acao: 'checkin_meu' }, 'ana', db))[1].perguntas, []);
  const [, cv] = await executar({ acao: 'checkin_config_ver' }, 'coach1', db);
  assert.equal(cv.padrao, true);
  assert.ok(cv.perguntas.length >= 5);
  assert.equal((await executar({ acao: 'checkin_config_salvar', perguntas: cv.perguntas }, 'ana', db))[0], 403);
  await executar({ acao: 'checkin_config_salvar', perguntas: cv.perguntas }, 'coach1', db);
  const [, m] = await executar({ acao: 'checkin_meu' }, 'ana', db);
  assert.equal(m.respondido, false);
  assert.equal((await executar({ acao: 'checkin_responder', respostas: {} }, 'ana', db))[0], 400);
  const [s, r] = await executar({ acao: 'checkin_responder', respostas: { peso: '72,4', sono: 4, dieta: 9, recado: 'Tudo certo' } }, 'ana', db);
  assert.equal(s, 200);
  assert.deepEqual(r.respostas, { peso: 72.4, sono: 4, recado: 'Tudo certo' }); // nota 9 é inválida
  assert.equal((await executar({ acao: 'checkin_meu' }, 'ana', db))[1].respondido, true);
  const [, p] = await executar({ acao: 'checkin_painel' }, 'coach1', db);
  assert.equal(p.responderam, 1);
  assert.deepEqual(p.alunos.map((a) => [a.nome, a.respondeu]), [['Bob', false], ['Ana', true]]); // quem falta primeiro
  const [, h] = await executar({ acao: 'checkin_do_aluno', aluno: 'ana' }, 'coach1', db);
  assert.equal(h.historico.length, 1);
  assert.equal(h.historico[0].respostas.peso, 72.4);
  assert.equal((await executar({ acao: 'checkin_do_aluno', aluno: 'eva' }, 'coach1', db))[0], 403);
});
