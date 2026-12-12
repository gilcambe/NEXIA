'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { executar } = require('../../netlify/functions/body-coach-chat.js');

// banco de mentira em memória (só o que a função usa)
function fakeDb() {
  const dados = {};
  let n = 0;
  const lista = (path) => Object.entries(dados[path] || {}).map(([id, d]) => ({ id, data: () => d }));
  const col = (path) => ({
    doc: (id) => ({
      get: async () => ({ id, exists: !!(dados[path] || {})[id], data: () => (dados[path] || {})[id] }),
      set: async (v, o) => { (dados[path] ||= {})[id] = o && o.merge ? { ...((dados[path] || {})[id] || {}), ...v } : v; },
      collection: (sub) => col(`${path}/${id}/${sub}`),
    }),
    add: async (v) => { const id = `m${++n}`; (dados[path] ||= {})[id] = v; return { id }; },
    where: (campo, op, val) => ({ limit: () => ({ get: async () => ({ docs: lista(path).filter((d) => d.data()[campo] === val) }) }) }),
    orderBy: (campo) => ({ limit: (k) => ({ get: async () => ({ docs: lista(path).sort((a, b) => String(b.data()[campo]).localeCompare(String(a.data()[campo]))).slice(0, k) }) }) }),
  });
  return { collection: col, dados };
}

async function equipe() {
  const db = fakeDb();
  const [, c] = await executar({ acao: 'perfil', papel: 'coach', nome: 'Gil' }, 'coach1', db);
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Ana' }, 'ana', db);
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Bob' }, 'bob', db);
  await executar({ acao: 'vincular', codigo: c.perfil.codigo }, 'ana', db);
  await db.collection('bodycoach_users').doc('ana').collection('profile').doc('main').set({ onboarding: { level: 'Iniciante', days: 3 }, mobility: ['Gestante'] });
  return db;
}


test('ficha do coach guarda bi-set, técnica da última série e cadência (e ignora valor inválido)', async () => {
  const db = await equipe();
  const ficha = { nome: 'Técnicas', dias: [{ titulo: 'A', exercicios: [
    { id: 'supino_reto', nome: 'Supino reto', series: 4, reps: '8', descanso: 90, biset: true, tecnica: 'drop', cadencia: '3-0-1' },
    { id: 'crucifixo', nome: 'Crucifixo', series: 3, reps: '12', descanso: 60, tecnica: 'inventada', cadencia: '<script>' },
  ] }] };
  const [s] = await executar({ acao: 'ficha_salvar', com: 'ana', ficha }, 'coach1', db);
  assert.equal(s, 200);
  const [a, b] = db.dados['bodycoach_users/ana/profile'].main.ficha_coach.dias[0].exercicios;
  assert.equal(a.biset, true);
  assert.equal(a.tecnica, 'drop');
  assert.equal(a.cadencia, '3-0-1');
  assert.equal(b.biset, undefined);
  assert.equal(b.tecnica, undefined);
  assert.equal(b.cadencia, undefined);
});

test('telas: montar ficha tem técnica, cadência e bi-set; treino traz a técnica marcada', () => {
  const ler = (p) => require('fs').readFileSync(require('path').join(__dirname, '../../apps/body-coach/src', p), 'utf8');
  const ed = ler('pages/coach/components/FichaEditor.tsx');
  assert.match(ed, /Técnica na última série/);
  assert.match(ed, /data-testid="ficha-biset"/);
  assert.match(ler('lib/coach/fichaCoach.ts'), /tecnicaCoach: x\.tecnica/);
  assert.match(ler('pages/workout/page.tsx'), /tecnicaInicial=\{exercise\.tecnicaCoach && currentSets\.length === exercise\.targetSets - 1/);
});
