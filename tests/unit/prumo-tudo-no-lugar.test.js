'use strict';
// Dono 03/12: "Tudo deve ser atualizado... saldo bancário, investimentos, dívidas... tudo que eu mandar por voz, print
// ou PDF deve reconhecer e cadastrar no local certo". Voz: saldo e dívida vão para a conta/investimento/dívida que já
// existe; vários arquivos de tipos diferentes são separados, cada um para a sua tela.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const f = require('../../netlify/functions/prumo-lib/falar.js');
const ler = (n) => fs.readFileSync(path.join(__dirname, '../../prumo', n), 'utf8');

function banco() {
  const dados = new Map();
  const filhos = (c) => [...dados.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'));
  const col = (c) => ({ path: c,
    doc: (id) => ({ set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); },
      get: async () => ({ exists: dados.has(`${c}/${id}`), data: () => dados.get(`${c}/${id}`) }), collection: (n) => col(`${c}/${id}/${n}`) }),
    get: async () => ({ docs: filhos(c).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where: () => col(c), orderBy: () => col(c), limit: () => col(c) });
  return { dados, db: { collection: col } };
}

test('TL1: voz entende saldo de conta, de investimento e dívida (e várias numa frase)', () => {
  const e = (t) => f.entenderFala(t, '2026-12-03');
  assert.deepEqual(e('o saldo do nubank é dois mil e trezentos')[0].saldo, { nome: 'Nubank', valor: 2300, investimento: false });
  assert.deepEqual(e('minha previdência está em 99 mil')[0].saldo, { nome: 'Previdência', valor: 99000, investimento: true });
  assert.deepEqual(e('devo cinco mil pro banco do brasil')[0].divida, { credor: 'Banco do brasil', saldo: 5000, tipo_divida: 'outro' });
  assert.equal(e('financiamento do carro de 40 mil no santander')[0].divida.tipo_divida, 'financiamento');
  assert.deepEqual(e('tenho 2 mil no nubank e devo 500 pro joão').map((p) => p.tipo), ['saldo', 'divida']);
  assert.equal(e('gastei 30 no uber')[0].tipo, 'lancamentos', 'gasto continua gasto');
  assert.equal(e('quanto devo?')[0].tipo, 'pergunta', 'pergunta continua pergunta');
  assert.equal(e('conta de luz de 180 vence dia 10')[0].tipo, 'conta');
});

test('TL2: saldo falado vai para a conta/investimento/dívida que já existe; sem nada parecido, cria', async () => {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco(); p.deps.db = () => b.db; p.deps.agora = () => new Date('2026-12-03T18:00:00Z'); p.deps.fetch = async () => { throw new Error('sem rede'); };
  b.dados.set('prumo_users/u1/contas/k1', { nome: 'Nubank', tipo: 'corrente', instituicao: 'Nubank', saldo: 100, moeda: 'BRL' });
  b.dados.set('prumo_users/u1/carteira/a', { nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Participante', tipo: 'previdencia', valor: 60000, data_valor: '2026-10-01' });
  b.dados.set('prumo_users/u1/carteira/b', { nome: 'PLANO DE PREVIDÊNCIA EMPRESA X — Patrocinadora', tipo: 'previdencia', valor: 30000, data_valor: '2026-10-01' });
  b.dados.set('prumo_users/u1/dividas/d1', { credor: 'João', tipo: 'outro', saldo: 800, juros_mes: 0, parcela: 0 });
  const r = await p.agir('u1', { acao: 'falar_entender', texto: 'tenho 2 mil no nubank e devo 500 pro joão e minha previdência está em 99 mil' });
  assert.equal(r[0], 200);
  const [s1, d1, s2] = r[1].pedidos;
  assert.deepEqual(s1.alvo, { destino: 'conta', id: 'k1', nome: 'Nubank', antes: 100 });
  assert.deepEqual(d1.alvo, { destino: 'divida', id: 'd1', nome: 'João', antes: 800 });
  assert.equal(s2.alvo.destino, 'investimento'); assert.equal(s2.alvo.itens.length, 2); assert.equal(s2.alvo.dividido, true);
  assert.equal(Math.round((s2.alvo.itens[0].novo + s2.alvo.itens[1].novo) * 100) / 100, 99000);
  assert.equal(b.dados.get('prumo_users/u1/contas/k1').saldo, 100, 'entender não grava');
  assert.equal((await p.agir('u1', { acao: 'saldo_falado_gravar', alvo: s1.alvo, valor: 2000 }))[0], 200);
  assert.equal(b.dados.get('prumo_users/u1/contas/k1').saldo, 2000);
  assert.equal(b.dados.get('prumo_users/u1/contas/k1').instituicao, 'Nubank', 'não perde os outros dados');
  await p.agir('u1', { acao: 'saldo_falado_gravar', alvo: d1.alvo, valor: 500 });
  assert.equal(b.dados.get('prumo_users/u1/dividas/d1').saldo, 500);
  await p.agir('u1', { acao: 'saldo_falado_gravar', alvo: s2.alvo, valor: 99000, itens: s2.alvo.itens.map((i) => ({ id: i.id, valor: String(i.novo) })) });
  assert.equal(b.dados.get('prumo_users/u1/carteira/a').data_valor, '2026-12-03');
  assert.equal(b.dados.get('prumo_users/u1/carteira/a').saldo_fonte, 'voz');
  const n = await p.agir('u1', { acao: 'falar_entender', texto: 'o saldo do itaú é 1200 e devo 3 mil pro santander' });
  assert.deepEqual(n[1].pedidos.map((x) => x.alvo.destino), ['conta_nova', 'divida_nova']);
  await p.agir('u1', { acao: 'saldo_falado_gravar', alvo: n[1].pedidos[1].alvo, valor: 3000, nome: 'Santander' });
  assert.ok([...b.dados.entries()].some(([k, v]) => k.includes('/dividas/dv-') && v.credor === 'Santander' && v.saldo === 3000));
  delete p.deps.fetch;
});

test('TL3: vários arquivos de tipos diferentes: cada um para a sua tela; Compartilhar tem "Descobrir sozinho"', () => {
  const l = ler('lancar.js');
  assert.match(l, /async function separarEntregar\(arqs, msg, aoAbrir\)/);
  assert.match(l, /docs\.map\(async \(a\) =>/, 'classifica cada arquivo');
  assert.match(l, /MB\.filaDocs = grupos\.slice\(1\)/);
  assert.match(ler('app.js'), /\['auto', '🔎 Descobrir sozinho \(recomendado\)', null\]/);
  assert.match(ler('falar.js'), /function desenharSaldo\(box, p\)/);
  assert.match(ler('falar.js'), /saldo_falado_gravar/);
});
