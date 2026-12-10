'use strict';
// Plano KERNEX Finance 09/12/2026, Fase 3 (T3.5/T3.7): fatura itemizada. Uma fatura que hoje é UM lançamento
// agregado ("Fatura aberta", despesa) se quebra nas compras, uma por lançamento. Dados de teste (fictícios, só
// em memória): nada aqui toca a produção nem o lançamento real de dezembro (id 1a498894f267b6ae469c).
// Regras provadas: itens somam exatamente o total; os totais do mês não mudam; repetir não duplica; soma
// divergente não grava nada; desfazer volta o agregado e tira os itens.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

const AGREGADA = { id: 'fat-agregada-teste', data: '2026-12-06', descricao: 'Fatura Cartão Teste - Dezembro', valor: 1250.4, tipo: 'despesa', categoria: 'outros' };
const OUTROS = [
  { id: 'px-teste', data: '2026-12-01', descricao: 'Pagamento Pix teste', valor: 39, tipo: 'despesa', categoria: 'compras' },
  { id: 'rc-teste', data: '2026-12-02', descricao: 'Pix recebido teste', valor: 1621, tipo: 'receita', categoria: 'renda' },
];
const ITENS = [
  { data: '2026-12-01', descricao: 'Mercado Teste', estabelecimento: 'Mercado Teste', valor: 800.4, tipo: 'despesa', categoria: 'alimentacao' },
  { data: '2026-12-03', descricao: 'Posto Teste', estabelecimento: 'Posto Teste', valor: 250, tipo: 'despesa', categoria: 'transporte' },
  { data: '2026-12-05', descricao: 'Farmácia Teste', estabelecimento: 'Farmácia Teste', valor: 200, tipo: 'despesa', categoria: 'saude' },
];

async function montar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  const base = b.collection('prumo_users').doc('u');
  await base.collection('lancamentos').doc(AGREGADA.id).set({ ...AGREGADA, status: 'realizado' });
  for (const l of OUTROS) await base.collection('lancamentos').doc(l.id).set({ ...l, status: 'realizado' });
  return (x) => P.agir('u', x);
}
async function totaisMes(A, mes = '2026-12') { const [, r] = await A({ acao: 'lanc_listar', mes }); return r; }

test('itens somam o total da fatura e os totais do mês não mudam', async () => {
  const A = await montar();
  const antes = await totaisMes(A);
  assert.equal(antes.despesas, 1289.4); assert.equal(antes.receitas, 1621); assert.equal(antes.total, 3);

  const [, ag] = await A({ acao: 'fatura_agregadas' });
  assert.ok(ag.itens.some((x) => x.id === AGREGADA.id), 'a agregada aparece como candidata');

  const [st, r] = await A({ acao: 'fatura_itemizar', id: AGREGADA.id, itens: ITENS });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.total, 1250.4); assert.equal(r.soma_itens, 1250.4); assert.equal(r.itens, 3); assert.equal(r.arquivado, true);

  const [, det] = await A({ acao: 'fatura_itens', id: AGREGADA.id });
  assert.equal(det.total, 1250.4); assert.equal(det.soma_itens, 1250.4); assert.equal(det.diferenca, 0); assert.equal(det.itens.length, 3);
  assert.ok(det.itens.every((x) => x.fatura_id === AGREGADA.id && x.documento === 'fatura_item'));
  assert.deepEqual(det.itens.map((x) => x.valor).sort((a, b) => a - b), [200, 250, 800.4]);

  const depois = await totaisMes(A);
  assert.equal(depois.despesas, antes.despesas, 'despesas do mês idênticas');
  assert.equal(depois.receitas, antes.receitas);
  assert.equal(Math.round((depois.receitas - depois.despesas) * 100) / 100, Math.round((antes.receitas - antes.despesas) * 100) / 100);
  assert.equal(depois.por_categoria.outros, undefined, 'o agregado em "outros" saiu');
  assert.equal(depois.por_categoria.alimentacao, 800.4);
  assert.equal(depois.por_categoria.transporte, 250);
  assert.equal(depois.por_categoria.saude, 200);
  assert.equal(depois.total, 5, '3 itens + 2 outros (o agregado foi arquivado, não apagado)');

  const [, arq] = await A({ acao: 'arquivados_listar' });
  assert.equal(arq.itens.length, 1); assert.equal(arq.itens[0].motivo, 'fatura_itemizada');
  assert.equal(arq.itens[0].id, AGREGADA.id); assert.equal(arq.itens[0].item_ids.length, 3);

  const [, ag2] = await A({ acao: 'fatura_agregadas' });
  assert.ok(!ag2.itens.some((x) => x.id === AGREGADA.id), 'detalhada não é mais candidata');
});

test('repetir o detalhamento não cria lançamento duplicado', async () => {
  const A = await montar();
  assert.equal((await A({ acao: 'fatura_itemizar', id: AGREGADA.id, itens: ITENS }))[0], 200);
  const meio = await totaisMes(A);
  const [st, r] = await A({ acao: 'fatura_itemizar', id: AGREGADA.id, itens: ITENS });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.ja_existiam, 3); assert.equal(r.itens, 3); assert.equal(r.arquivado, false, 'o agregado já estava arquivado');
  const depois = await totaisMes(A);
  assert.equal(depois.total, meio.total); assert.equal(depois.despesas, meio.despesas);
  const [, det] = await A({ acao: 'fatura_itens', id: AGREGADA.id });
  assert.equal(det.itens.length, 3, 'nada duplicado');
});

test('soma divergente não grava nada e mostra a diferença', async () => {
  const A = await montar();
  const antes = await totaisMes(A);
  const [st, r] = await A({ acao: 'fatura_itemizar', id: AGREGADA.id, itens: ITENS.slice(0, 2) }); // 1050,40 ≠ 1250,40
  assert.equal(st, 422, JSON.stringify(r));
  assert.equal(r.soma_itens, 1050.4); assert.equal(r.total_fatura, 1250.4); assert.equal(r.diferenca, 200);
  const depois = await totaisMes(A);
  assert.equal(depois.despesas, antes.despesas); assert.equal(depois.total, antes.total);
  const [, det] = await A({ acao: 'fatura_itens', id: AGREGADA.id });
  assert.equal(det.itens.length, 0, 'nenhum item gravado');
  const [, arq] = await A({ acao: 'arquivados_listar' });
  assert.equal(arq.itens.length, 0, 'o agregado continua na lista');
});

test('desfazer volta o agregado e tira os itens (totais voltam)', async () => {
  const A = await montar();
  const antes = await totaisMes(A);
  assert.equal((await A({ acao: 'fatura_itemizar', id: AGREGADA.id, itens: ITENS }))[0], 200);
  assert.equal((await A({ acao: 'arquivado_desfazer', id: AGREGADA.id }))[0], 200);
  const depois = await totaisMes(A);
  assert.equal(depois.despesas, antes.despesas); assert.equal(depois.total, antes.total);
  assert.equal(depois.por_categoria.outros, 1250.4);
  const [, det] = await A({ acao: 'fatura_itens', id: AGREGADA.id });
  assert.equal(det.itens.length, 0, 'os itens sumiram junto com o desfazer');
  assert.equal(det.soma_itens, 0); assert.equal(det.total, 1250.4);
});

test('fatura canônica (fat-...) não é detalhada aqui: 409 e nada muda', async () => {
  const A = await montar();
  assert.equal((await A({ acao: 'fatura_gravar', nome: 'Cartão Teste', valor: 500, vencimento: '2026-12-10' }))[0], 200);
  const antes = await totaisMes(A);
  const [st, r] = await A({ acao: 'fatura_itemizar', id: 'fat-2026-12-10-cartao-teste', itens: [{ data: '2026-12-01', descricao: 'Loja Teste', valor: 500, tipo: 'despesa', categoria: 'compras' }] });
  assert.equal(st, 409, JSON.stringify(r));
  const depois = await totaisMes(A);
  assert.equal(depois.despesas, antes.despesas); assert.equal(depois.total, antes.total);
});

test('duas compras idênticas na mesma fatura viram dois itens (sem colidir)', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  const base = b.collection('prumo_users').doc('u');
  await base.collection('lancamentos').doc('fat-agregada-iguais').set({ data: '2026-12-06', descricao: 'Fatura Cartão Teste - Dezembro', valor: 78, tipo: 'despesa', categoria: 'outros', status: 'realizado' });
  const A = (x) => P.agir('u', x);
  const iguais = [0, 1].map(() => ({ data: '2026-12-02', descricao: 'Pix Teste', estabelecimento: 'Pix Teste', valor: 39, tipo: 'despesa', categoria: 'compras' }));
  const [st, r] = await A({ acao: 'fatura_itemizar', id: 'fat-agregada-iguais', itens: iguais });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal(r.itens, 2); assert.equal(r.soma_itens, 78);
  assert.equal(new Set(r.item_ids).size, 2, 'ids distintos');
  const [, det] = await A({ acao: 'fatura_itens', id: 'fat-agregada-iguais' });
  assert.equal(det.itens.length, 2); assert.equal(det.diferenca, 0);
});
