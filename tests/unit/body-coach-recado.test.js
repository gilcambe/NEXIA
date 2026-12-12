'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { executar } = require('../../netlify/functions/body-coach-chat.js');

// banco de mentira em memória (só o que as funções usam)
function fakeDb() {
  const dados = {};
  let n = 0;
  const lista = (path) => Object.entries(dados[path] || {}).map(([id, d]) => ({ id, data: () => d }));
  const col = (path) => ({
    doc: (id) => ({
      get: async () => ({ id, exists: !!(dados[path] || {})[id], data: () => (dados[path] || {})[id] }),
      set: async (v, o) => { (dados[path] ||= {})[id] = o && o.merge ? { ...((dados[path] || {})[id] || {}), ...v } : v; },
      delete: async () => { delete (dados[path] || {})[id]; },
      collection: (sub) => col(`${path}/${id}/${sub}`),
    }),
    add: async (v) => { const id = `m${++n}`; (dados[path] ||= {})[id] = v; return { id }; },
    where: (campo, op, val) => ({ get: async () => ({ docs: lista(path).filter((d) => d.data()[campo] === val) }) }),
    orderBy: (campo) => ({ limit: (k) => ({ get: async () => ({ docs: lista(path).sort((a, b) => String(b.data()[campo]).localeCompare(String(a.data()[campo]))).slice(0, k) }) }) }),
  });
  return { collection: col, dados };
}

test('BCR1. recado_enviar: coach envia apenas para seus alunos', async () => {
  const db = fakeDb();
  // Coach e 2 alunos
  await executar({ acao: 'perfil', papel: 'coach', nome: 'Gil' }, 'coach1', db);
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Ana' }, 'aluno1', db);
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Bob' }, 'aluno2', db);
  
  // Vincular (o diretório é atualizado pelo vinculoDe/vincular)
  await db.collection('bc_diretorio').doc('aluno1').set({ coachUid: 'coach1', id: 'aluno1' }, { merge: true });
  await db.collection('bc_diretorio').doc('aluno2').set({ coachUid: 'coach1', id: 'aluno2' }, { merge: true });
  await db.collection('bc_diretorio').doc('aluno3').set({ coachUid: 'outro', id: 'aluno3' }, { merge: true });

  const [s, r] = await executar({ 
    acao: 'recado_enviar', 
    texto: 'Olá, treino hoje!', 
    alunos: ['aluno1', 'aluno2', 'aluno3'] 
  }, 'coach1', db);
  
  assert.equal(s, 200);
  assert.equal(r.enviados, 2, 'deve enviar apenas para os 2 alunos vinculados');
  
  const msgs1 = db.dados[`bc_conversas/${['coach1', 'aluno1'].sort().join('__')}/mensagens`];
  assert.ok(msgs1, 'conversa criada');
  assert.equal(Object.values(msgs1)[0].texto, 'Olá, treino hoje!');
  
  const msgs3 = db.dados[`bc_conversas/${['coach1', 'aluno3'].sort().join('__')}/mensagens`];
  assert.equal(msgs3, undefined, 'não deve enviar para aluno de outro coach');
});
