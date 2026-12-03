'use strict';
// Dono 03/12: "Tudooo deve ser automaticamente". Contas fixas entram sozinhas como previstas, notificação do banco vira
// lançamento (sem duplicar, ignora código/promoção), link de captura secreto, rotina 1x por dia.
const test = require('node:test');
const assert = require('node:assert/strict');
const a = require('../../netlify/functions/prumo-lib/automatico.js');

function banco() {
  const dados = new Map();
  const filhos = (c) => [...dados.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'));
  const col = (c) => ({ path: c,
    doc: (id) => ({ set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); },
      get: async () => ({ exists: dados.has(`${c}/${id}`), data: () => dados.get(`${c}/${id}`) }), collection: (n) => col(`${c}/${id}/${n}`) }),
    get: async () => ({ docs: filhos(c).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where: () => col(c), orderBy: () => col(c), limit: () => col(c) });
  return { dados, db: { collection: col } };
}
const L = (data, descricao, valor, tipo = 'despesa', categoria = 'moradia') => ({ data, descricao, estabelecimento: descricao, valor, tipo, categoria });

test('AU1: conta que se repete 3 meses vira prevista no mês, na data de sempre; dia passado não inventa', () => {
  const lancs = [L('2026-09-10', 'Internet Vivo', 100), L('2026-10-10', 'Internet Vivo', 100), L('2026-11-10', 'Internet Vivo', 102),
    L('2026-09-01', 'Aluguel', 1500), L('2026-10-01', 'Aluguel', 1500), L('2026-11-01', 'Aluguel', 1500),
    L('2026-10-05', 'Netflix', 40), L('2026-11-05', 'Netflix', 40), // só 2 meses
    L('2026-09-20', 'Mercado', 300), L('2026-10-20', 'Mercado', 700), L('2026-11-20', 'Mercado', 450)]; // valor varia muito
  const f = a.fixasDoMes(lancs, '2026-12-03');
  assert.deepEqual(f.map((x) => [x.descricao, x.data]), [['Internet Vivo', '2026-12-10']]);
  assert.equal(f[0].valor, 100.67);
  assert.equal(a.fixasDoMes([...lancs, L('2026-12-09', 'Internet Vivo', 100)], '2026-12-03').length, 0, 'já tem no mês');
});

test('AU2: notificação do banco vira lançamento; código e promoção são ignorados', () => {
  const n = (t) => a.lerNotificacao(t, '2026-12-03');
  assert.deepEqual(n('Compra aprovada no cartão final 1234 de R$ 45,90 em IFOOD *RESTAURANTE'), { data: '2026-12-03', descricao: 'IFOOD *RESTAURANTE', estabelecimento: 'IFOOD *RESTAURANTE', valor: 45.9, tipo: 'despesa', categoria: 'alimentacao', instituicao: null });
  assert.equal(n('Nubank: Compra de R$ 1.120,00 APROVADA em POSTO SHELL').valor, 1120);
  assert.equal(n('Nubank: Compra de R$ 120,00 APROVADA em POSTO SHELL').categoria, 'transporte');
  const pix = n('Você recebeu um Pix de R$ 300,00 de JOAO SILVA');
  assert.equal(pix.tipo, 'receita'); assert.equal(pix.descricao, 'Pix de JOAO SILVA');
  assert.equal(n('Pix enviado: R$ 80,00 para Maria').descricao, 'Pix para Maria');
  assert.equal(n('Seu código de verificação é 123456'), null);
  assert.equal(n('Promoção: ganhe 50% de desconto em compras acima de R$ 100'), null);
  assert.equal(n('Bom dia! Confira as novidades'), null);
});

test('AU3: rotina cria a conta fixa uma vez, roda 1x por dia e grava investimentos; apagar não faz voltar', async () => {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco(); p.deps.db = () => b.db; p.deps.agora = () => new Date('2026-12-03T12:00:00Z'); p.deps.fetch = async () => { throw new Error('sem rede'); };
  for (const [i, d] of ['2026-09-10', '2026-10-10', '2026-11-10'].entries()) b.dados.set(`prumo_users/u1/lancamentos/x${i}`, L(d, 'Internet Vivo', 100));
  const r1 = await p.agir('u1', { acao: 'rotina_automatica' });
  assert.equal(r1[0], 200); assert.equal(r1[1].contas_fixas.length, 1);
  const auto = [...b.dados.entries()].filter(([k, v]) => k.includes('/lancamentos/auto-') && v.origem === 'automatico');
  assert.equal(auto.length, 1); assert.equal(auto[0][1].data, '2026-12-10');
  const r2 = await p.agir('u1', { acao: 'rotina_automatica' });
  assert.equal(r2[1].ja_rodou_hoje, true);
  b.dados.delete(auto[0][0]);
  const r3 = await p.agir('u1', { acao: 'rotina_automatica', forcar: true });
  assert.equal(r3[1].contas_fixas.length, 0, 'apagou: não volta este mês');
  delete p.deps.fetch;
});

test('AU4: link secreto de captura grava a notificação da pessoa certa, sem duplicar', async () => {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco(); p.deps.db = () => b.db; p.deps.agora = () => new Date('2026-12-03T12:00:00Z');
  const { token } = (await p.agir('u9', { acao: 'captura_link' }))[1];
  assert.match(token, /^[a-f0-9]{48}$/);
  assert.ok(![...b.dados.keys()].some((k) => k.includes(token)), 'o código não fica guardado, só o hash');
  const ev = (q, body) => ({ httpMethod: 'POST', headers: {}, queryStringParameters: q, body });
  const ruim = await p.handler(ev({ captura: 'f'.repeat(48) }, 'Compra de R$ 10,00 em X'));
  assert.equal(ruim.statusCode, 401);
  const r = await p.handler(ev({ captura: token }, JSON.stringify({ titulo: 'Itaú', texto: 'Compra aprovada de R$ 32,50 em PADARIA PAO BOM' })));
  assert.equal(r.statusCode, 200);
  const r2 = await p.handler(ev({ captura: token }, JSON.stringify({ titulo: 'Itaú', texto: 'Compra aprovada de R$ 32,50 em PADARIA PAO BOM' })));
  assert.equal(JSON.parse(r2.body).repetido, true);
  const ls = [...b.dados.entries()].filter(([k]) => k.startsWith('prumo_users/u9/lancamentos/nt-')).map(([, v]) => v);
  assert.equal(ls.length, 1); assert.equal(ls[0].valor, 32.5); assert.equal(ls[0].conferir, true); assert.equal(ls[0].categoria, 'alimentacao');
  await p.agir('u9', { acao: 'captura_link', desligar: true });
  assert.equal((await p.handler(ev({ captura: token }, 'Compra de R$ 10,00 em X'))).statusCode, 401, 'desligado: link para de funcionar');
});

test('AU5: apagar meus dados também derruba o link de captura', async () => {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco(); p.deps.db = () => b.db; p.deps.agora = () => new Date('2026-12-03T12:00:00Z');
  await p.agir('u7', { acao: 'captura_link' });
  assert.equal([...b.dados.keys()].filter((k) => k.startsWith('prumo_captura/')).length, 1);
  const r = await p.agir('u7', { acao: 'meus_dados_apagar', confirmacao: 'APAGAR' });
  assert.equal(r[0], 200);
  assert.equal([...b.dados.keys()].filter((k) => k.startsWith('prumo_captura/')).length, 0);
});
