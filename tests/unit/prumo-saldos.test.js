'use strict';
// Dono 03/12 (site da previdência com o total certo e o app com valor antigo): previdência, FGTS e o que não tem cotação se
// atualizam digitando ou por print; a data de cada saldo aparece; passou de 30 dias, aviso.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const s = require('../../netlify/functions/prumo-lib/saldos.js');
const ler = (f) => fs.readFileSync(path.join(__dirname, '../../prumo', f), 'utf8');

function banco() {
  const dados = new Map();
  const filhos = (c) => [...dados.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'));
  const col = (c) => ({ path: c,
    doc: (id) => ({ set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); },
      get: async () => ({ exists: dados.has(`${c}/${id}`), data: () => dados.get(`${c}/${id}`) }), collection: (n) => col(`${c}/${id}/${n}`) }),
    get: async () => ({ docs: filhos(c).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where: () => col(c), orderBy: () => col(c), limit: () => col(c) });
  return { dados, db: { collection: col } };
}
const PART = { id: 'a', nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Participante', tipo: 'previdencia', valor: 60000, data_valor: '2026-10-15' };
const PATR = { id: 'b', nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Patrocinadora', tipo: 'previdencia', valor: 30000, data_valor: '2026-10-15' };
const FGTS = { id: 'c', nome: 'EMPRESA X LTDA', tipo: 'fgts', valor: 5000, data_valor: '2026-11-20' };

test('SL1: só o que não tem fonte automática entra na lista, com dias e aviso de antigo', () => {
  const p = s.pendentes([PART, FGTS, { id: 'd', nome: 'Petrobras', tipo: 'acoes', ticker: 'PETR4', quantidade: 10, valor: 300 }, { id: 'e', nome: 'CDB Banco X', tipo: 'renda_fixa', valor: 1000 }], '2026-12-03');
  assert.deepEqual(p.map((x) => [x.id, x.dias, x.velho]), [['a', 49, true], ['c', 13, false]]);
});

test('SL2: print da previdência só com o TOTAL é dividido entre Participante e Patrocinadora na proporção de antes', () => {
  const r = s.casarSaldos([PART, PATR], { itens: [], conferencia: [{ total_print: 99000 }] });
  assert.equal(r[0].como, 'dividido'); assert.equal(r[0].total, 99000);
  assert.equal(Math.round((r[0].novo + r[1].novo) * 100) / 100, 99000, 'a soma bate com o total');
  const um = s.casarSaldos([PART, PATR], { itens: [{ nome: 'Plano de Previdência Empresa X', valor: 99000 }] });
  assert.equal(um[0].como, 'dividido');
  const dois = s.casarSaldos([PART, PATR], { itens: [{ nome: 'Empresa X Participante', valor: 66500 }, { nome: 'Empresa X Patrocinadora', valor: 32500 }] });
  assert.deepEqual(dois.map((x) => [x.novo, x.como]), [[66500, 'print'], [32500, 'print']]);
  const tres = s.casarSaldos([PART, PATR, FGTS], { itens: [], conferencia: [{ total_print: 99000 }] });
  assert.deepEqual(tres.map((x) => x.como), ['dividido', 'dividido', null], 'o total da previdência não vai para o FGTS');
  assert.deepEqual(s.casarSaldos([PART, FGTS], { itens: [], conferencia: [{ total_print: 5 }] }).map((x) => x.novo), [null, null], 'sem grupo claro não chuta');
  const fg = s.casarSaldos([PART, PATR, FGTS], { itens: [{ nome: 'FGTS EMPRESA X LTDA', valor: 9100 }] });
  assert.deepEqual(fg.map((x) => x.novo), [null, null, 9100]);
});

test('SL3: saldo_atualizar grava valor e data de hoje, guarda o anterior e o Patrimônio usa o novo', async () => {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco(); p.deps.db = () => b.db; p.deps.agora = () => new Date('2026-12-03T17:00:00Z'); p.deps.fetch = async () => { throw new Error('sem rede'); };
  for (const x of [PART, PATR, FGTS]) { const { id, ...v } = x; b.dados.set(`prumo_users/u1/carteira/${id}`, v); }
  let r = await p.agir('u1', { acao: 'patrimonio_resumo' });
  assert.equal(r[1].atualizacao.saldos_manuais, 3); assert.equal(r[1].atualizacao.saldos_manuais_velhos, 2);
  r = await p.agir('u1', { acao: 'saldo_atualizar', fonte: 'print', itens: [{ id: 'a', valor: '66.000,00' }, { id: 'b', valor: '33000' }] });
  assert.equal(r[0], 200); assert.equal(r[1].atualizados.length, 2);
  const a = b.dados.get('prumo_users/u1/carteira/a');
  assert.equal(a.valor, 66000); assert.equal(a.data_valor, '2026-12-03'); assert.equal(a.saldo_anterior, 60000); assert.equal(a.saldo_fonte, 'print');
  r = await p.agir('u1', { acao: 'patrimonio_resumo' });
  assert.equal(r[1].composicao.find((x) => x.id === 'previdencia').valor, 99000);
  assert.equal(r[1].atualizacao.saldos_manuais_velhos, 0);
  assert.equal((await p.agir('u1', { acao: 'saldo_atualizar', itens: [{ id: 'zz', valor: '1' }] }))[0], 404);
  assert.equal((await p.agir('u1', { acao: 'saldo_atualizar', itens: [{ id: 'a', valor: 'abc' }] }))[0], 400);
  delete p.deps.fetch;
});

test('SL4: telas: data em cada ativo, tocar em previdência abre Atualizar saldos, botão Atualizar tudo, print de previdência vai para Saldos', () => {
  assert.match(ler('investimentos.js'), /if \(x\.sem_fonte\) \{ MB\.saldosIds = \[x\.id\]; MB\.abrirAba\('saldos'\)/);
  assert.match(ler('investimentos.js'), /saldo de \$\{d\}/);
  assert.match(ler('patrimonio.js'), /id="kp-tudo"/);
  assert.match(ler('app.js'), /saldos: '#sl-arq'/);
  assert.deepEqual(require('../../netlify/functions/prumo-lib/tipo.js').DESTINO.previdencia, { aba: 'saldos', modo: 'saldos', nome: 'saldo da previdência' });
});
