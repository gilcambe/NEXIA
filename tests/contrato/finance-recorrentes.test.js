'use strict';
// Contas fixas declaradas em orcamento/atual.fixas viram previsto no dia de sempre, sem duplicar:
// id determinístico por fixa+mês, e conta já lançada no mês (manual ou automática) nunca é duplicada.
const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../../netlify/functions/prumo.js');

function banco() {
  const dados = new Map();
  const filhos = (c) => [...dados.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'));
  const col = (c) => ({ path: c,
    doc: (id) => ({ set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); },
      get: async () => ({ exists: dados.has(`${c}/${id}`), data: () => dados.get(`${c}/${id}`) }), collection: (n) => col(`${c}/${id}/${n}`) }),
    get: async () => ({ docs: filhos(c).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where: () => col(c), orderBy: () => col(c), limit: () => col(c) });
  return { dados, db: { collection: col } };
}

function preparar(iso) {
  const b = banco(); p.deps.db = () => b.db; p.deps.agora = () => new Date(iso); p.deps.fetch = async () => { throw new Error('sem rede'); };
  return b;
}
const orcamento = (b, fixas) => b.dados.set('prumo_users/u1/orcamento/atual', { fixas });
const recs = (b) => [...b.dados.entries()].filter(([k]) => k.includes('/lancamentos/rec-')).map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
const rotina = () => p.agir('u1', { acao: 'rotina_automatica', forcar: true });

test('REC1: fixa com dia futuro gera exatamente um previsto no dia de sempre, marcado como fixa', async () => {
  const b = preparar('2026-12-03T12:00:00Z');
  orcamento(b, [{ nome: 'Aluguel', valor: 1500, dia: 10 }]);
  const r = await rotina();
  assert.equal(r[0], 200);
  assert.equal(r[1].contas_fixas.length, 1);
  assert.deepEqual(r[1].contas_fixas[0], { descricao: 'Aluguel', valor: 1500, data: '2026-12-10', tipo: 'despesa', origem: 'fixa' });
  assert.equal(recs(b).length, 1);
  const l = recs(b)[0];
  assert.match(l.id, /^rec-2026-12-[a-f0-9]{18}$/);
  assert.equal(l.data, '2026-12-10');
  assert.ok(l.data > '2026-12-03', 'data futura: nasce previsto');
  assert.equal(l.descricao, 'Aluguel'); assert.equal(l.estabelecimento, 'Aluguel');
  assert.equal(l.valor, 1500); assert.equal(l.tipo, 'despesa'); assert.equal(l.categoria, 'outros');
  assert.equal(l.moeda, 'BRL'); assert.equal(l.perfil, 'pf');
  assert.equal(l.documento, 'automatico'); assert.equal(l.origem, 'recorrencia');
  assert.ok(l.criado_em);
});

test('REC2: rodar a rotina duas vezes (forcar) não gera nada a mais', async () => {
  const b = preparar('2026-12-03T12:00:00Z');
  orcamento(b, [{ nome: 'Aluguel', valor: 1500, dia: 10 }]);
  const r1 = await rotina();
  assert.equal(r1[1].contas_fixas.length, 1);
  const r2 = await rotina();
  assert.equal(r2[1].contas_fixas.length, 0, 'segunda rodada não gera nada');
  assert.equal(recs(b).length, 1, 'só um lançamento rec- no mês');
});

test('REC3: conta já lançada manualmente no mês (mesmo nome normalizado e valor) suprime a geração', async () => {
  const b = preparar('2026-12-03T12:00:00Z');
  b.dados.set('prumo_users/u1/lancamentos/manual1', { data: '2026-12-05', descricao: 'energia eletrica', estabelecimento: 'Energia Elétrica',
    valor: 200, tipo: 'despesa', categoria: 'moradia', moeda: 'BRL', perfil: 'pf', origem: 'manual' });
  orcamento(b, [{ nome: 'Energia Elétrica', valor: 200, dia: 15 }, { nome: 'Internet', valor: 99.9, dia: 20 }]);
  const r = await rotina();
  assert.equal(r[1].contas_fixas.length, 1, 'só a fixa sem lançamento manual gera');
  assert.equal(r[1].contas_fixas[0].descricao, 'Internet');
  assert.equal(recs(b).length, 1);
  assert.equal(recs(b)[0].descricao, 'Internet');
});

test('REC4: fixa com dia já passado (e fixa sem dia, que vira dia 1) não gera nada', async () => {
  const b = preparar('2026-12-03T12:00:00Z');
  orcamento(b, [{ nome: 'Aluguel', valor: 1500, dia: 2 }, { nome: 'Sem dia', valor: 50, dia: null }]);
  const r = await rotina();
  assert.equal(r[1].contas_fixas.length, 0);
  assert.equal(recs(b).length, 0, 'nunca inventa gasto no passado');
});

test('REC5: dia 31 cai no último dia do mês curto', async () => {
  const b = preparar('2027-02-10T12:00:00Z'); // fevereiro de 2027 tem 28 dias
  orcamento(b, [{ nome: 'Aluguel', valor: 1500, dia: 31 }]);
  const r = await rotina();
  assert.equal(r[1].contas_fixas.length, 1);
  assert.equal(r[1].contas_fixas[0].data, '2027-02-28');
  assert.equal(recs(b).length, 1);
  assert.equal(recs(b)[0].data, '2027-02-28');
  assert.match(recs(b)[0].id, /^rec-2027-02-[a-f0-9]{18}$/);
});
