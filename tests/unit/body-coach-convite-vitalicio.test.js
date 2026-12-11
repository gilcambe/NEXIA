'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { executar } = require('../../netlify/functions/body-coach-chat.js');
const { acessoDe } = require('../../netlify/functions/body-coach/acesso.js');

function fakeDb() {
  const dados = {};
  const lista = (p) => Object.entries(dados[p] || {}).map(([id, d]) => ({ id, data: () => d }));
  const col = (p) => ({
    doc: (id) => ({
      get: async () => ({ id, exists: !!(dados[p] || {})[id], data: () => (dados[p] || {})[id] }),
      set: async (v, o) => { (dados[p] ||= {})[id] = o && o.merge ? { ...((dados[p] || {})[id] || {}), ...v } : v; },
    }),
    add: async (v) => { const id = `p${Math.random()}`; (dados[p] ||= {})[id] = v; return { id }; },
    where: (c, op, val) => ({ limit: () => ({ get: async () => ({ docs: lista(p).filter((d) => d.data()[c] === val) }) }) }),
    orderBy: () => ({ limit: (k) => ({ get: async () => ({ docs: lista(p).slice(0, k) }) }) }),
  });
  return { collection: col, dados };
}

test('convite vitalício: o dono cria convite vitalício e o usuário ganha acesso sem prazo', async () => {
  const db = fakeDb();

  // Criar convite vitalício
  const [stCriar, rCriar] = await executar({ acao: 'cupom_convite', tipo: 'vitalicio' }, 'dono', db, { master: true });
  assert.equal(stCriar, 200);
  assert.match(rCriar.cupom.codigo, /^CV[A-Z0-9]{6}$/);
  assert.equal(rCriar.cupom.vitalicio, true);

  // Consultar convite
  const [stVer, rVer] = await executar({ acao: 'cupom_ver', codigo: rCriar.cupom.codigo }, 'amigo', db, {});
  assert.equal(stVer, 200);
  assert.equal(rVer.vitalicio, true);

  // Usar convite vitalício
  const [stUsar, rUsar] = await executar({ acao: 'cupom_usar', codigo: rCriar.cupom.codigo }, 'amigo', db, { email: 'amigo@teste.com' });
  assert.equal(stUsar, 200);
  assert.equal(rUsar.ok, true);
  assert.equal(rUsar.vitalicio, true);

  // Situação da conta fica como isento
  const ac = await acessoDe(db, 'amigo', { email: 'amigo@teste.com' });
  assert.equal(ac.situacao, 'isento');
  assert.equal(ac.dias, null);

  // Cupom tem uso único: segundo amigo não pode reutilizar
  const [stSegundo] = await executar({ acao: 'cupom_usar', codigo: rCriar.cupom.codigo }, 'outro', db, { email: 'outro@teste.com' });
  assert.equal(stSegundo, 404);
});

test('presente vitalício: o dono presenteia vitalício existente ou pendente por e-mail', async () => {
  const db = fakeDb();

  // Presente vitalício para usuário que ainda não tem conta
  const [stPendente, rPendente] = await executar({ acao: 'dono_presente', email: 'novo@teste.com', vitalicio: true }, 'dono', db, { master: true });
  assert.equal(stPendente, 200);
  assert.equal(rPendente.pendente, true);
  assert.equal(rPendente.vitalicio, true);

  // Usuário entra pela primeira vez e já é isento vitalício
  const acNovo = await acessoDe(db, 'u_novo', { email: 'novo@teste.com' });
  assert.equal(acNovo.situacao, 'isento');
  assert.equal(acNovo.dias, null);

  // Presente vitalício para conta existente
  db.dados.bc_acesso = { u_existente: { email: 'existente@teste.com', inicio: Date.now() } };
  const [stExistente, rExistente] = await executar({ acao: 'dono_presente', email: 'existente@teste.com', vitalicio: true }, 'dono', db, { master: true });
  assert.equal(stExistente, 200);
  assert.equal(rExistente.vitalicio, true);

  const acExistente = await acessoDe(db, 'u_existente', { email: 'existente@teste.com' });
  assert.equal(acExistente.situacao, 'isento');
});
