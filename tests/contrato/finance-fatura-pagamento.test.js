'use strict';
// Dono 10/12: ele paga a fatura no dia 30, no fechamento, mesmo vencendo só em janeiro. A data do pagamento
// (pago_em) e a do vencimento ficam separadas e ligadas pelo fatura_id: pagar cedo não muda os totais do mês do
// pagamento, não duplica a fatura e a tela consegue mostrar "paga em 30/12, vence em 10/01".
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const FATURA_JAN = 'fat-2027-01-10-itau-uniclass-black';

function preparar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-30T12:00:00Z');
  return { b, A: (x) => P.agir('u', x) };
}
async function gravarFaturaJan(A, valor = 3020.13) {
  const [st, r] = await A({ acao: 'fatura_gravar', nome: 'Itaú Uniclass Black', valor, vencimento: '2027-01-10' });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.id, FATURA_JAN);
}
async function totaisMes(A, mes) { const [, r] = await A({ acao: 'lanc_listar', mes }); return r; }

test('pagar cedo em dezembro uma fatura que vence em janeiro não muda os totais de dezembro nem duplica a fatura', async () => {
  const { A } = preparar();
  await A({ acao: 'doc_confirmar', lancamentos: [{ data: '2026-12-05', descricao: 'Mercado', valor: 300, tipo: 'despesa', categoria: 'alimentacao' }] });
  await gravarFaturaJan(A);
  const antes = await totaisMes(A, '2026-12');
  assert.equal(antes.despesas, 300);
  const [st, r] = await A({ acao: 'fatura_pagar', fatura_id: FATURA_JAN, pago_em: '2026-12-30' });
  assert.equal(st, 200, JSON.stringify(r));
  assert.deepEqual([r.fatura_id, r.pago_em, r.vencimento, r.valor, r.quitada], [FATURA_JAN, '2026-12-30', '2027-01-10', 3020.13, true]);
  const dez = await totaisMes(A, '2026-12');
  assert.equal(dez.despesas, 300, 'o pagamento não vira despesa de dezembro');
  const [, todos] = await A({ acao: 'lanc_listar' });
  assert.equal(todos.lancamentos.filter((l) => l.categoria === 'fatura').length, 1, 'a fatura continua sendo uma só');
  const pag = dez.lancamentos.find((l) => l.tipo === 'pagamento_fatura');
  assert.ok(pag, 'o pagamento aparece na lista de dezembro');
  assert.deepEqual([pag.fatura_id, pag.pago_em, pag.vencimento], [FATURA_JAN, '2026-12-30', '2027-01-10']);
  const jan = await totaisMes(A, '2027-01');
  const fat = jan.lancamentos.find((l) => l.id === FATURA_JAN);
  assert.deepEqual([fat.pago_em, fat.vencimento, fat.valor], ['2026-12-30', '2027-01-10', 3020.13]);
  assert.equal(fat.pagamento_id, pag.id, 'a fatura aponta para o pagamento');
  // Pagar de novo no mesmo dia não cria outro pagamento.
  assert.equal((await A({ acao: 'fatura_pagar', fatura_id: FATURA_JAN, pago_em: '2026-12-30' }))[0], 200);
  const dez2 = await totaisMes(A, '2026-12');
  assert.equal(dez2.lancamentos.filter((l) => l.tipo === 'pagamento_fatura').length, 1);
  assert.equal(dez2.despesas, 300);
});

test('fatura_pagar: 404 sem fatura, 400 com data inválida; pagamento parcial não marca a fatura como paga', async () => {
  const { A } = preparar();
  await gravarFaturaJan(A);
  assert.equal((await A({ acao: 'fatura_pagar', vencimento: '2027-02-10', pago_em: '2026-12-30' }))[0], 404);
  assert.equal((await A({ acao: 'fatura_pagar', fatura_id: FATURA_JAN, pago_em: '30/12/2026' }))[0], 400);
  const [st, r] = await A({ acao: 'fatura_pagar', fatura_id: FATURA_JAN, pago_em: '2026-12-30', valor: 1000 });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.quitada, false);
  let jan = await totaisMes(A, '2027-01');
  assert.equal(jan.lancamentos.find((l) => l.id === FATURA_JAN).pago_em, undefined, 'parcial não marca a fatura');
  const pag = (await totaisMes(A, '2026-12')).lancamentos.find((l) => l.tipo === 'pagamento_fatura');
  assert.deepEqual([pag.fatura_id, pag.pago_em, pag.valor], [FATURA_JAN, '2026-12-30', 1000]);
  // Quitar o resto reusa o mesmo pagamento: continua sendo um só.
  const [st2, r2] = await A({ acao: 'fatura_pagar', fatura_id: FATURA_JAN, pago_em: '2026-12-30' });
  assert.equal(st2, 200, JSON.stringify(r2));
  assert.equal(r2.quitada, true);
  assert.equal(r2.id, pag.id);
  jan = await totaisMes(A, '2027-01');
  assert.equal(jan.lancamentos.find((l) => l.id === FATURA_JAN).pago_em, '2026-12-30');
  assert.equal((await totaisMes(A, '2026-12')).lancamentos.filter((l) => l.tipo === 'pagamento_fatura').length, 1);
});

test('doc_confirmar com pagamento ligado marca a fatura como paga e não muda os totais de dezembro', async () => {
  const { A } = preparar();
  const [stF, rF] = await A({ acao: 'fatura_gravar', nome: 'Itaú Uniclass Black', valor: 628.13, vencimento: '2027-01-06' });
  assert.equal(stF, 200, JSON.stringify(rF));
  const [st, r] = await A({ acao: 'doc_confirmar', lancamentos: [{ data: '2026-12-03', descricao: 'Pagamento fatura Itaú', valor: 628.13, tipo: 'pagamento_fatura', categoria: 'financeiro', fatura_id: rF.id, pago_em: '2026-12-30' }] });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.gravados, 1);
  const dez = await totaisMes(A, '2026-12');
  assert.equal(dez.despesas, 0, 'o pagamento não entra nas despesas');
  const pag = dez.lancamentos.find((l) => l.tipo === 'pagamento_fatura');
  assert.deepEqual([pag.fatura_id, pag.pago_em], [rF.id, '2026-12-30']);
  const jan = await totaisMes(A, '2027-01');
  const fat = jan.lancamentos.find((l) => l.id === rF.id);
  assert.deepEqual([fat.pago_em, fat.pagamento_id], ['2026-12-30', pag.id]);
});

test('fatura_pagamento_vincular: sugere sem gravar e aplica o vínculo sem quebrar os registros antigos', async () => {
  const { b, A } = preparar();
  const u = b.collection('prumo_users').doc('u');
  await u.collection('lancamentos').doc(FATURA_JAN).set({ data: '2027-01-10', vencimento: '2027-01-10', descricao: 'Fatura Itaú Uniclass Black', estabelecimento: 'Itaú Uniclass Black', valor: 3020.13, tipo: 'despesa', categoria: 'fatura', documento: 'fatura_total', status: 'previsto' });
  await u.collection('lancamentos').doc('pag-antigo-1').set({ data: '2026-12-30', descricao: 'PAGAMENTO DE FATURA', valor: 3020.13, tipo: 'pagamento_fatura', categoria: 'financeiro', status: 'realizado' });
  await u.collection('lancamentos').doc('pag-sem-fatura').set({ data: '2026-12-29', descricao: 'PAGAMENTO DE FATURA', valor: 999, tipo: 'pagamento_fatura', categoria: 'financeiro', status: 'realizado' });
  const [st, r] = await A({ acao: 'fatura_pagamento_vincular' });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.grava, false, 'sem aplicar, nada é gravado');
  assert.deepEqual(r.vinculos.map((v) => [v.pagamento_id, v.fatura_id, v.pago_em, v.vencimento, v.dias_antes]), [['pag-antigo-1', FATURA_JAN, '2026-12-30', '2027-01-10', 11]]);
  let pag = (await u.collection('lancamentos').doc('pag-antigo-1').get()).data();
  assert.equal(pag.fatura_id, undefined, 'o pagamento continua sem vínculo até aplicar');
  const [st2, r2] = await A({ acao: 'fatura_pagamento_vincular', aplicar: true });
  assert.equal(st2, 200, JSON.stringify(r2));
  assert.equal(r2.aplicados, 1);
  pag = (await u.collection('lancamentos').doc('pag-antigo-1').get()).data();
  assert.deepEqual([pag.fatura_id, pag.pago_em, pag.vencimento], [FATURA_JAN, '2026-12-30', '2027-01-10']);
  const fat = (await u.collection('lancamentos').doc(FATURA_JAN).get()).data();
  assert.deepEqual([fat.pago_em, fat.pagamento_id], ['2026-12-30', 'pag-antigo-1']);
  const sem = (await u.collection('lancamentos').doc('pag-sem-fatura').get()).data();
  assert.equal(sem.fatura_id, undefined, 'pagamento sem fatura correspondente não é ligado');
  const [, r3] = await A({ acao: 'fatura_pagamento_vincular', aplicar: true });
  assert.deepEqual([r3.vinculos, r3.aplicados], [[], 0], 'rodar de novo não religa nem duplica');
});

test('fatura_gravar de novo não apaga o pago_em da fatura já paga', async () => {
  const { A } = preparar();
  await gravarFaturaJan(A);
  await A({ acao: 'fatura_pagar', fatura_id: FATURA_JAN, pago_em: '2026-12-30' });
  const [st, r] = await A({ acao: 'fatura_gravar', nome: 'Itaú Uniclass Black', valor: 3100, vencimento: '2027-01-10' });
  assert.equal(st, 200, JSON.stringify(r));
  const jan = await totaisMes(A, '2027-01');
  const fat = jan.lancamentos.find((l) => l.id === FATURA_JAN);
  assert.deepEqual([fat.valor, fat.pago_em], [3100, '2026-12-30']);
  assert.ok(fat.pagamento_id, 'o pagamento continua ligado');
});

test('painel_resumo mostra o pago_em nas próximas contas', async () => {
  const { A } = preparar();
  await gravarFaturaJan(A);
  await A({ acao: 'fatura_pagar', fatura_id: FATURA_JAN, pago_em: '2026-12-30' });
  const [, p] = await A({ acao: 'painel_resumo' });
  const conta = p.proximas_contas.find((x) => x.id === FATURA_JAN);
  assert.ok(conta, JSON.stringify(p.proximas_contas));
  assert.deepEqual([conta.data, conta.valor, conta.pago_em], ['2027-01-10', 3020.13, '2026-12-30']);
});
