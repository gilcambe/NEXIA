'use strict';
// Contas fixas no contas do mês (PR #4463): a fixa não pode contar duas vezes
// quando o dono já lançou a mesma conta como lançamento previsto no mês
// (mesmo nome, mesmo valor e mesma data de vencimento).
const test = require('node:test');
const assert = require('node:assert/strict');
const { resumoPrevisto } = require('../../netlify/functions/prumo-lib/previsto');

const HOJE = '2026-12-10';
const MES = '2026-12';
const lancPrevisto = (over = {}) => ({ id: 'l1', tipo: 'despesa', descricao: 'Aluguel', valor: 1200, data: '2026-12-15', perfil: 'pf', ...over });
const fixa = (over = {}) => ({ nome: 'Aluguel', valor: 1200, dia: 15, ...over });
const resumo = ({ lancs = [], fixas = [] } = {}) => resumoPrevisto({ lancs, pagamentos: [], dividas: [], fixas }, MES, HOJE);

test('fixa sozinha aparece no contas do mês', () => {
  const r = resumo({ fixas: [fixa()] });
  assert.equal(r.a_pagar, 1200);
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].origem, 'fixa');
});

test('fixa já lançada como previsto não conta duas vezes', () => {
  const r = resumo({ lancs: [lancPrevisto()], fixas: [fixa()] });
  assert.equal(r.a_pagar, 1200, 'só o lançamento, a fixa não entra de novo');
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].origem, 'lancamento');
});

test('mesmo nome e valor, data diferente: a fixa não conta duas vezes (#4471)', () => {
  // A data não entra na dedup: pago antes, adiado ou lançado noutro dia continua sendo a mesma conta.
  const r = resumo({ lancs: [lancPrevisto({ data: '2026-12-20' })], fixas: [fixa()] });
  assert.equal(r.a_pagar, 1200, 'só o lançamento, a fixa não entra de novo');
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].origem, 'lancamento');
});

test('previsto gerado pela rotina (origem recorrencia) cobre a fixa, mesmo adiado', () => {
  const gerado = { id: 'rec-2026-12-abcdef0123456789', tipo: 'despesa', descricao: 'Aluguel', valor: 1200, data: '2026-12-22', perfil: 'pf', origem: 'recorrencia' };
  const r = resumo({ lancs: [gerado], fixas: [fixa()] });
  assert.equal(r.a_pagar, 1200, 'a rotina gerou o previsto e a fixa não entra de novo');
  assert.equal(r.itens.length, 1);
});

test('mesmo nome e data, valor diferente: as duas aparecem', () => {
  const r = resumo({ lancs: [lancPrevisto({ valor: 1100 })], fixas: [fixa()] });
  assert.equal(r.a_pagar, 2300);
  assert.equal(r.itens.length, 2);
});

test('nome diferente: as duas aparecem; acento e maiúscula não enganam a dedup', () => {
  const r = resumo({ lancs: [lancPrevisto({ descricao: 'ALUGUÉL' })], fixas: [fixa()] });
  assert.equal(r.a_pagar, 1200, 'Aluguél com acento é a mesma conta que Aluguel');
  const r2 = resumo({ lancs: [lancPrevisto()], fixas: [fixa({ nome: 'Condomínio' })] });
  assert.equal(r2.a_pagar, 2400);
});

test('duas fixas iguais e um lançamento: só uma fixa é coberta', () => {
  const r = resumo({ lancs: [lancPrevisto()], fixas: [fixa(), fixa()] });
  assert.equal(r.a_pagar, 2400);
  assert.equal(r.itens.length, 2);
});
