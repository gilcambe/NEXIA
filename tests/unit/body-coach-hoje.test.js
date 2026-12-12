'use strict';
// "Hoje" do coach, risco com check-in/hábitos e lembretes das pendências (12/12/2026).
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
    limit: (k) => ({ get: async () => ({ docs: lista(p).slice(0, k) }) }),
    orderBy: (campo) => ({ limit: (k) => ({ get: async () => ({ docs: lista(p).slice(0, k) }) }) }),
  });
  return { collection: col, dados };
}
const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);

async function montar() {
  const db = fakeDb();
  const [, c] = await executar({ acao: 'perfil', papel: 'coach', nome: 'Gil' }, 'coach1', db);
  for (const [id, nome] of [['ana', 'Ana'], ['bob', 'Bob']]) { await executar({ acao: 'perfil', papel: 'aluno', nome }, id, db); await executar({ acao: 'vincular', codigo: c.perfil.codigo }, id, db); }
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Eva' }, 'eva', db); // sem coach
  return db;
}
const { sinaisCheckin } = require('../../netlify/functions/body-coach/hoje.js');
const { lembrarCheckin, lembrarTermo, lembrarHabitos, rodarPendencias } = require('../../netlify/functions/body-coach/pendencias.js');
const fs = require('node:fs');
const path = require('node:path');

test('sinais do check-in: notas 1-2 contam, fome não, dor só se relatada', () => {
  assert.deepEqual(sinaisCheckin({ sono: 2, energia: 1, fome: 1, treino: 4 }), { baixas: ['sono', 'energia'], dor: false });
  assert.equal(sinaisCheckin({ dor: 'Joelho direito' }).dor, true);
  assert.equal(sinaisCheckin({ dor: 'Não' }).dor, false);
  assert.equal(sinaisCheckin({ dor: 'nada' }).dor, false);
});

test('coach_hoje: só o coach; junta check-in, termo, hábitos, horários e sinais', async () => {
  const db = await montar();
  assert.equal((await executar({ acao: 'coach_hoje' }, 'ana', db))[0], 403);
  // vazio: nada ligado
  let [s, h] = await executar({ acao: 'coach_hoje' }, 'coach1', db);
  assert.equal(s, 200);
  assert.deepEqual([h.horarios, h.checkin.faltam, h.termo.pendentes, h.habitosBaixos, h.alertasCheckin], [[], [], [], [], []]);
  // liga check-in; Ana responde com sono baixo e dor
  const [, cv] = await executar({ acao: 'checkin_config_ver' }, 'coach1', db);
  await executar({ acao: 'checkin_config_salvar', perguntas: cv.perguntas }, 'coach1', db);
  await executar({ acao: 'checkin_responder', respostas: { sono: 1, energia: 2, dor: 'ombro' } }, 'ana', db);
  // termo ligado; ninguém aceitou
  await executar({ acao: 'termo_salvar', texto: 'Eu declaro que estou apto para treinar e sigo as orientações do meu coach.' }, 'coach1', db);
  // hábitos para o Bob, nada marcado
  await executar({ acao: 'habitos_definir', aluno: 'bob', metas: [{ nome: 'Água 2L', icone: 'agua' }] }, 'coach1', db);
  // horário de hoje com a Ana
  await executar({ acao: 'horarios_salvar', fixos: [], avulsos: [{ data: hoje, hora: '07:00', duracao: 60, alunoUid: 'ana', local: 'Academia' }] }, 'coach1', db);
  [s, h] = await executar({ acao: 'coach_hoje' }, 'coach1', db);
  assert.equal(s, 200);
  assert.deepEqual(h.checkin.faltam.map((a) => a.uid), ['bob']);
  assert.equal(h.checkin.responderam, 1);
  assert.deepEqual(h.termo.pendentes.map((a) => a.uid).sort(), ['ana', 'bob']);
  assert.deepEqual(h.habitosBaixos.map((a) => [a.uid, a.adesao7]), [['bob', 0]]);
  assert.deepEqual(h.alertasCheckin.map((a) => [a.uid, a.notasBaixas, a.dor]), [['ana', ['sono', 'energia'], true]]);
  assert.equal(h.horarios.length, 1);
  assert.equal(h.horarios[0].aluno, 'Ana');
  assert.deepEqual(h.sinais.ana, { notasBaixas: ['sono', 'energia'], dor: true });
  assert.equal(h.sinais.bob.habitos7, 0);
  assert.equal(h.sinais.bob.semCheckin, true);
  assert.ok(!JSON.stringify(h).includes('eva'), 'aluno de outro coach não aparece');
});

test('lembretes: só para quem tem aparelho, uma vez por semana/dia, sem gravar nada no check-in nem no termo', async () => {
  const db = await montar();
  const [, cv] = await executar({ acao: 'checkin_config_ver' }, 'coach1', db);
  await executar({ acao: 'checkin_config_salvar', perguntas: cv.perguntas }, 'coach1', db);
  await executar({ acao: 'checkin_responder', respostas: { sono: 4 } }, 'ana', db);
  await executar({ acao: 'termo_salvar', texto: 'Eu declaro que estou apto para treinar e sigo as orientações do meu coach.' }, 'coach1', db);
  await executar({ acao: 'habitos_definir', aluno: 'bob', metas: [{ nome: 'Água 2L', icone: 'agua' }, { nome: 'Dormir 8h', icone: 'sono' }] }, 'coach1', db);
  // Bob tem aparelho (inscrição falsa: o envio falha, mas a marca prova que foi tentado uma vez só)
  db.dados.bc_push = { bob: { subs: [{ endpoint: 'https://exemplo.invalid/x', keys: { p256dh: 'x', auth: 'y' } }] } };
  const antesCheckins = JSON.stringify(db.dados.bc_checkins);
  const antesAceites = JSON.stringify(db.dados.bc_termo_aceites || {});
  const t = Date.now();
  await lembrarCheckin(db, t); await lembrarTermo(db, t); await lembrarHabitos(db, t);
  const semana = require('../../netlify/functions/body-coach/checkin.js').semanaDe(hoje);
  assert.equal(db.dados.bc_push.bob.lembrouCheckin, semana);
  assert.equal(db.dados.bc_push.bob.lembrouTermo, semana);
  assert.equal(db.dados.bc_push.bob.lembrouHabitos, hoje);
  assert.equal(db.dados.bc_push.ana, undefined, 'sem aparelho, nada é criado');
  assert.equal(JSON.stringify(db.dados.bc_checkins), antesCheckins);
  assert.equal(JSON.stringify(db.dados.bc_termo_aceites || {}), antesAceites);
  // painel do termo continua "pendente" para o Bob (lembrete não vira aceite)
  const [, tp] = await executar({ acao: 'termo_painel' }, 'coach1', db);
  assert.equal(tp.alunos.find((a) => a.uid === 'bob').situacao, 'pendente');
  // Bob marca os 2 hábitos: amanhã não haveria lembrete (já fechou o dia)
  db.dados.bc_push.bob.lembrouHabitos = 'outro-dia';
  await executar({ acao: 'habito_marcar', id: db.dados.bc_habitos.bob.metas[0].id }, 'bob', db);
  await executar({ acao: 'habito_marcar', id: db.dados.bc_habitos.bob.metas[1].id }, 'bob', db);
  await lembrarHabitos(db, t);
  assert.equal(db.dados.bc_push.bob.lembrouHabitos, 'outro-dia');
});

test('pendências só rodam nos horários certos', async () => {
  const db = await montar();
  // 2026-12-13 é domingo; 13:00 UTC = 10:00 de Brasília
  assert.equal(await rodarPendencias(db, Date.parse('2026-12-13T13:00:00Z'), '09:55'), undefined);
  assert.deepEqual(Object.keys(await rodarPendencias(db, Date.parse('2026-12-13T13:00:00Z'), '10:00')), ['checkin']);
  assert.deepEqual(Object.keys(await rodarPendencias(db, Date.parse('2026-12-14T13:00:00Z'), '10:00')), ['termo']);
  assert.deepEqual(Object.keys(await rodarPendencias(db, Date.parse('2026-12-14T23:00:00Z'), '20:00')), ['habitos']);
});

test('risco de desistir usa check-in e hábitos; tela Hoje ligada em Alunos', () => {
  const src = (p) => fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src', p), 'utf8');
  const g = src('lib/geniais.ts');
  assert.match(g, /check-in com notas baixas/);
  assert.match(g, /relatou dor no check-in/);
  assert.match(g, /hábitos em \$\{s\.habitos7\}% na semana/);
  const m = src('pages/coach/MeusAlunos.tsx');
  assert.match(m, /<HojeCoach dados=\{hoje\} \/>/);
  assert.match(m, /riscoDesistir\(a, p\?\.cobra !== false, hoje\?\.sinais\[a\.uid\]\)/);
  assert.match(src('pages/coach/components/HojeCoach.tsx'), /data-testid="coach-hoje"/);
  assert.match(fs.readFileSync(path.join(__dirname, '../../netlify/functions/body-coach/lembretes.js'), 'utf8'), /rodarPendencias\(db, t, s\)/);
});
