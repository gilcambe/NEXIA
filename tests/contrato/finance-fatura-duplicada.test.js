'use strict';
// Plano KERNEX Finance 09/12/2026, Fase 1: os 11 lançamentos de dezembro/2026 (valores reais, nomes trocados: o repositório é público).
// Antes: despesas 6.785,39. Depois de tirar a cópia da fatura: despesas 3.765,26, receitas 1.629,20, saldo -2.136,06.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../netlify/functions/prumo.js');
const { detectarFaturasDuplicadas } = require('../../netlify/functions/prumo-lib/duplicidade');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

const DEZ = [
  { id: 'fat-2026-12-10-itau-uniclass-black-itau', data: '2026-12-10', vencimento: '2026-12-10', descricao: 'Fatura Itau Uniclass Black Itau', valor: 628.13, tipo: 'despesa', categoria: 'fatura' },
  { id: '1a498894f267b6ae469c', data: '2026-12-06', descricao: 'Fatura aberta - Dezembro', valor: 3020.13, tipo: 'despesa', categoria: 'outros' },
  { id: 'fat-2026-12-06-itau-uniclass-black-itau', data: '2026-12-06', vencimento: '2026-12-06', descricao: 'Fatura Itau Uniclass Black Itau', valor: 3020.13, tipo: 'despesa', categoria: 'fatura' },
  { id: 'pg1', data: '2026-12-03', descricao: 'PAGAMENTO DE FATURA FATURA PAGA ITAU UNICLAS', valor: 1192.75, tipo: 'pagamento_fatura', categoria: 'financeiro' },
  { id: 'px1', data: '2026-12-01', descricao: 'PAGAMENTO DE PIX QR CODE SMARTPAYLTDA', valor: 39, tipo: 'despesa', categoria: 'compras' },
  { id: 'px2', data: '2026-12-02', descricao: 'PAGAMENTO DE PIX QR CODE SMARTPAYLTDA', valor: 39, tipo: 'despesa', categoria: 'compras' },
  { id: 'px3', data: '2026-12-03', descricao: 'PAGAMENTO DE PIX QR CODE I C V LTDA', valor: 39, tipo: 'despesa', categoria: 'compras' },
  { id: 'rc1', data: '2026-12-02', descricao: 'PIX RECEBIDO PESSOA DA FAMILIA', valor: 1621, tipo: 'receita', categoria: 'renda' },
  { id: 'rd1', data: '2026-12-02', descricao: 'Rendimentos poupanca', valor: 1.91, tipo: 'receita', categoria: 'investimentos' },
  { id: 'rd2', data: '2026-12-02', descricao: 'Rendimentos poupanca', valor: 6.29, tipo: 'receita', categoria: 'investimentos' },
  { id: 'tp1', data: '2026-12-01', descricao: 'PIX ENVIADO TITULAR DA CONTA', valor: 12000, tipo: 'transferencia_propria', categoria: 'financeiro' },
];

async function montar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  for (const { id, ...l } of DEZ) await b.collection('prumo_users').doc('u').collection('lancamentos').doc(id).set({ ...l, status: 'realizado' });
  return (x) => P.agir('u', x);
}

test('detector: acha só o par de 06/12 de R$ 3.020,13', () => {
  const pares = detectarFaturasDuplicadas(DEZ);
  assert.equal(pares.length, 1);
  assert.equal(pares[0].canonico.id, 'fat-2026-12-06-itau-uniclass-black-itau');
  assert.equal(pares[0].duplicado.id, '1a498894f267b6ae469c');
});

test('dezembro real: antes 6.785,39; relatório não grava; depois 3.765,26 e saldo -2.136,06; desfazer volta', async () => {
  const A = await montar();
  let [, r] = await A({ acao: 'lanc_listar', mes: '2026-12' });
  assert.equal(r.despesas, 6785.39); assert.equal(r.receitas, 1629.2); assert.equal(r.total, 11);

  const [st, rel] = await A({ acao: 'fatura_duplicadas' });
  assert.equal(st, 200); assert.equal(rel.grava, false); assert.equal(rel.pares.length, 1);
  [, r] = await A({ acao: 'lanc_listar', mes: '2026-12' });
  assert.equal(r.total, 11, 'o relatório não mexe em nada');

  assert.equal((await A({ acao: 'fatura_duplicada_remover', id: 'fat-2026-12-06-itau-uniclass-black-itau' }))[0], 409, 'nunca tira a fatura canônica');
  assert.equal((await A({ acao: 'fatura_duplicada_remover', id: '1a498894f267b6ae469c' }))[0], 200);
  [, r] = await A({ acao: 'lanc_listar', mes: '2026-12' });
  assert.equal(r.despesas, 3765.26); assert.equal(r.receitas, 1629.2); assert.equal(r.total, 10);
  assert.equal(Math.round((r.receitas - r.despesas) * 100) / 100, -2136.06);
  assert.equal(r.por_categoria.outros, undefined);

  const [, arq] = await A({ acao: 'arquivados_listar' });
  assert.equal(arq.itens.length, 1); assert.equal(arq.itens[0].motivo, 'duplicidade_fatura');
  assert.equal(arq.itens[0].canonico_id, 'fat-2026-12-06-itau-uniclass-black-itau');

  assert.equal((await A({ acao: 'arquivado_desfazer', id: '1a498894f267b6ae469c' }))[0], 200);
  [, r] = await A({ acao: 'lanc_listar', mes: '2026-12' });
  assert.equal(r.despesas, 6785.39); assert.equal(r.total, 11);
});

test('pagamento de fatura e Pix para si mesmo nunca somam nos totais', async () => {
  const A = await montar();
  await A({ acao: 'fatura_duplicada_remover', id: '1a498894f267b6ae469c' });
  const [, r] = await A({ acao: 'lanc_listar', mes: '2026-12' });
  assert.equal(r.despesas, 3765.26); // 628,13 + 3.020,13 + 117,00
  assert.ok(!Object.values(r.por_categoria).includes(12000));
  assert.ok(!Object.values(r.por_categoria).includes(1192.75));
});

test('gravar de novo o total da fatura como lançamento comum é recusado', async () => {
  const A = await montar();
  await A({ acao: 'fatura_duplicada_remover', id: '1a498894f267b6ae469c' });
  const [st, r] = await A({ acao: 'doc_confirmar', lancamentos: [{ data: '2026-12-06', descricao: 'Fatura aberta - Dezembro', valor: 3020.13, tipo: 'despesa', categoria: 'outros' }] });
  assert.equal(st, 200); assert.equal(r.gravados, 0); assert.equal(r.rejeitados.length, 1);
  const [, l] = await A({ acao: 'lanc_listar', mes: '2026-12' });
  assert.equal(l.despesas, 3765.26);
});
