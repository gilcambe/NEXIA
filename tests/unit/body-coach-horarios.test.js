'use strict';
// Agenda do coach: horários fixos/avulsos, cancelar um dia, aluno vê só os dele.
const test = require('node:test');
const assert = require('node:assert/strict');
const { executar } = require('../../netlify/functions/body-coach-chat.js');
const { proximos } = require('../../netlify/functions/body-coach/horarios.js');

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

test('coach salva horário fixo e avulso; aluno de fora é ignorado; próximos 7 dias', async () => {
  const db = await montar();
  const [s, r] = await executar({ acao: 'horarios_salvar', fixos: [{ alunoUid: 'ana', dia: diaDe(hoje), hora: '07:00' }, { alunoUid: 'eva', dia: 1, hora: '08:00' }, { alunoUid: 'bob', dia: 1, hora: '25:00' }], avulsos: [{ alunoUid: 'bob', data: mais(hoje, 2), hora: '18:30', local: 'Parque' }] }, 'coach1', db);
  assert.equal(s, 200);
  assert.equal(r.fixos.length, 1); // eva não é aluna; 25:00 é inválido
  assert.equal(r.avulsos.length, 1);
  const [, v] = await executar({ acao: 'horarios_ver' }, 'coach1', db);
  assert.deepEqual(v.alunos.map((a) => a.nome), ['Ana', 'Bob']);
  assert.equal(v.proximos.filter((x) => x.alunoUid === 'ana').length, 1); // 1 vez por semana em 7 dias
  assert.equal(v.proximos[0].data, hoje);
  assert.ok(v.proximos.some((x) => x.alunoUid === 'bob' && x.local === 'Parque'));
});

test('cancelar um dia só avisa e o aluno vê só os horários dele', async () => {
  const db = await montar();
  const [, r] = await executar({ acao: 'horarios_salvar', fixos: [{ alunoUid: 'ana', dia: diaDe(hoje), hora: '07:00' }, { alunoUid: 'bob', dia: diaDe(hoje), hora: '09:00' }] }, 'coach1', db);
  const idAna = r.fixos[0].id;
  assert.equal((await executar({ acao: 'horario_cancelar', data: hoje, id: idAna }, 'coach1', db))[0], 200);
  const [, a] = await executar({ acao: 'meus_horarios' }, 'ana', db);
  assert.equal(a.horarios.length, 2); // hoje e daqui a 7 dias
  assert.equal(a.horarios[0].cancelado, true);
  assert.equal(a.horarios[1].cancelado, false);
  assert.ok(a.horarios.every((h) => h.hora === '07:00')); // nada do Bob
  assert.equal(a.horarios[0].alunoUid, undefined); // não expõe ids
  assert.equal((await executar({ acao: 'horarios_ver' }, 'ana', db))[0], 403);
  const [, e] = await executar({ acao: 'meus_horarios' }, 'eva', db);
  assert.deepEqual(e.horarios, []);
  // voltar o horário
  await executar({ acao: 'horario_cancelar', data: hoje, id: idAna, cancelar: false }, 'coach1', db);
  assert.equal((await executar({ acao: 'meus_horarios' }, 'ana', db))[1].horarios[0].cancelado, false);
});

test('proximos ordena por data e hora', () => {
  const doc = { fixos: [{ id: 'a', alunoUid: 'x', dia: diaDe(hoje), hora: '18:00' }], avulsos: [{ id: 'b', alunoUid: 'y', data: hoje, hora: '06:00' }] };
  assert.deepEqual(proximos(doc, hoje, 1).map((x) => x.hora), ['06:00', '18:00']);
});

test('janela livre', () => {
  const { livreAdicionar, livrePedir } = require('../../netlify/functions/body-coach/horarios.js');
  let avulsos = livreAdicionar([], hoje, '10:00', 60, 'Academia');
  assert.equal(avulsos[0].alunoUid, 'LIVRE');
  avulsos = livrePedir(avulsos, avulsos[0].id, 'aluno1');
  assert.equal(avulsos[0].alunoUid, 'aluno1');
});
