'use strict';
// Dono 03/12: "mandar gastos, compras, recebimentos e lista de compras por voz e ele organizar tudo nos lugares certos,
// como se tivesse uma Alexa dentro". Frases faladas -> pedido certo; nada grava sem a pessoa confirmar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../../netlify/functions/prumo-lib/frase');
const V = require('../../netlify/functions/prumo-lib/falar');
const p = require('../../netlify/functions/prumo.js');

const HOJE = '2026-12-02';
const L = (t) => { const r = F.interpretarFrases(t, HOJE); assert.equal(r.ok, true, t); return r.lancamentos.map((l) => [l.descricao, l.valor, l.tipo, l.categoria, l.data]); };

test('FV1. várias coisas numa frase viram vários lançamentos, com categoria e data certas', () => {
  assert.deepEqual(L('gastei 30 no uber e 50 no mercado'), [['Uber', 30, 'despesa', 'transporte', HOJE], ['Mercado', 50, 'despesa', 'alimentacao', HOJE]]);
  assert.deepEqual(L('ontem gastei 30 no uber, 50 no mercado e 12 na padaria').map((x) => x[4]), ['2026-12-01', '2026-12-01', '2026-12-01']);
  assert.deepEqual(L('recebi 100 do João e 50 da Maria').map((x) => x[2]), ['receita', 'receita']);
  assert.deepEqual(L('gastei 42,50 no almoço e 8 no café').map((x) => x[1]), [42.5, 8]);
  assert.deepEqual(L('arroz e feijão 30'), [['Arroz e feijão', 30, 'despesa', 'outros', HOJE]]); // pedaço sem valor fica junto
});

test('FV2. número falado por extenso e valor certo quando há outros números', () => {
  assert.equal(L('gastei cinquenta reais na farmácia')[0][1], 50);
  assert.equal(L('paguei dois mil e quinhentos de aluguel')[0][1], 2500);
  assert.equal(L('recebi três mil e quinhentos de salário')[0][1], 3500);
  assert.equal(L('gastei vinte e cinco reais e cinquenta centavos no lanche')[0][1], 25.5);
  assert.equal(L('paguei cento e vinte de luz e oitenta e nove de internet').map((x) => x[1]).join(), '120,89');
  assert.equal(L('comprei 2 pizzas por 60')[0][1], 60);
  assert.equal(L('comprei um tênis de 300')[0][0], 'Tênis'); // "um" sozinho não vira 1
  assert.equal(L('2 mil de aluguel')[0][1], 2000);
  assert.equal(F.extensoParaNumeros('cento e vinte e cinco reais'), '125 reais');
});

test('FV3. pix: descrição limpa e "recebi pix" é entrada', () => {
  assert.equal(L('pix de 200 do João')[0][0], 'Pix do João');
  assert.equal(L('recebi pix de 200 do João')[0][2], 'receita');
});

const tipos = (t) => V.entenderFala(t, HOJE).map((x) => x.tipo);
test('FV4. cada pedido vai para o lugar certo: gasto, lista, conta, pergunta', () => {
  assert.deepEqual(tipos('gastei 42 no almoço'), ['lancamentos']);
  assert.deepEqual(tipos('coloca arroz na lista do mercado'), ['lista']);
  assert.deepEqual(tipos('conta de luz de 180 vence dia 10'), ['conta']);
  assert.deepEqual(tipos('quanto gastei este mês?'), ['pergunta']);
  assert.deepEqual(tipos('crie um limite de 300 para lazer'), ['pergunta']); // o assistente faz a proposta
  assert.deepEqual(tipos('gastei 50 no mercado e coloca leite na lista'), ['lancamentos', 'lista']);
});

test('FV5. lista de compras por voz: itens, quantidade, unidade, nome da lista, tirar e ler', () => {
  const a = V.entenderFala('coloca arroz, feijão e 2 leites na lista do mercado', HOJE)[0];
  assert.equal(a.acao, 'adicionar'); assert.equal(a.lista, 'Mercado');
  assert.deepEqual(a.itens.map((i) => [i.nome, i.qtd]), [['Arroz', 1], ['Feijão', 1], ['Leites', 2]]);
  const b = V.entenderFala('põe 2 quilos de tomate e uma dúzia de ovos na lista da feira', HOJE)[0];
  assert.equal(b.lista, 'Feira'); assert.deepEqual(b.itens.map((i) => [i.nome, i.qtd, i.unidade]), [['Tomate', 2, 'kg'], ['Ovos', 1, 'dz']]);
  assert.deepEqual(V.entenderFala('acabou o café', HOJE)[0].itens.map((i) => i.nome), ['Café']);
  assert.deepEqual(V.entenderFala('preciso comprar pão e manteiga', HOJE)[0].itens.map((i) => i.nome), ['Pão', 'Manteiga']);
  const t = V.entenderFala('tira o arroz da lista do mercado', HOJE)[0];
  assert.equal(t.acao, 'remover'); assert.deepEqual(t.itens.map((i) => i.nome), ['Arroz']);
  const l = V.entenderFala('o que falta na lista do mercado?', HOJE)[0];
  assert.equal(l.acao, 'ler'); assert.equal(l.lista, 'Mercado');
});

test('FV6. conta a pagar: nome, valor e vencimento (dia que já passou = mês que vem)', () => {
  const c = V.entenderFala('conta de luz de 180 vence dia 10', HOJE)[0].conta;
  assert.deepEqual([c.descricao, c.valor, c.vencimento, c.categoria], ['Conta de luz', 180, '2026-12-10', 'moradia']);
  assert.equal(V.entenderFala('boleto da escola de 450 reais para dia 1', HOJE)[0].conta.vencimento, '2027-01-01');
  assert.equal(V.entenderFala('a conta de internet de 99,90 vence amanhã', HOJE)[0].conta.vencimento, '2026-12-03');
  assert.equal(V.entenderFala('conta de água de 80', HOJE)[0].tipo, 'lancamentos'); // sem vencimento: é gasto de hoje
});

function bancoFalso() {
  const dados = new Map();
  const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); }, get: async () => { const v = dados.get(`${c}/${id}`); return { exists: !!v, data: () => v }; } }),
    get: async () => ({ docs: [...dados.entries()].filter(([x]) => x.startsWith(c + '/') && !x.slice(c.length + 1).includes('/')).map(([x, v]) => ({ id: x.split('/').pop(), data: () => v })) }) });
  return { collection: col, dados };
}
async function comBanco(fn) {
  const banco = bancoFalso(); const antes = { db: p.deps.db, agora: p.deps.agora };
  p.deps.db = () => banco; p.deps.agora = () => new Date('2026-12-02T15:00:00Z');
  try { await fn(banco); } finally { Object.assign(p.deps, antes); }
}
const qtos = (b, n) => [...b.dados.keys()].filter((k) => k.includes('/' + n + '/')).length;

test('FV7. falar_entender não grava nada; lista_itens cria, junta sem repetir e tira', async () => {
  await comBanco(async (b) => {
    const [s, r] = await p.agir('u1', { acao: 'falar_entender', texto: 'gastei 30 no uber e coloca arroz e feijão na lista do mercado' });
    assert.equal(s, 200); assert.equal(r.pedidos.length, 2); assert.match(r.pedidos[1].resumo, /lista Mercado: arroz, feijão/);
    assert.equal(b.dados.size, 0, 'entender não pode gravar');
    assert.equal((await p.agir('u1', { acao: 'falar_entender', texto: '  ' }))[0], 400);
    const c1 = (await p.agir('u1', { acao: 'lista_itens', lista: 'Mercado', itens: [{ nome: 'Arroz' }, { nome: 'Feijão' }] }))[1];
    assert.equal(c1.criada, true); assert.equal(c1.lista.faltam, 2);
    const c2 = (await p.agir('u1', { acao: 'lista_itens', lista: 'mercado', itens: [{ nome: 'arroz' }, { nome: 'Leite', qtd: 2 }] }))[1];
    assert.equal(c2.criada, false); assert.equal(c2.lista.itens.length, 3, 'arroz não repete');
    assert.equal(qtos(b, 'listas'), 1);
    const c3 = (await p.agir('u1', { acao: 'lista_itens', lista: 'Mercado', acao_lista: 'remover', itens: [{ nome: 'arroz' }, { nome: 'Banana' }] }))[1];
    assert.match(c3.resposta, /Tirei arroz/); assert.match(c3.resposta, /Não achei banana/);
    const listas = (await p.agir('u1', { acao: 'lista_listar' }))[1].listas;
    assert.deepEqual(listas[0].itens.map((i) => i.nome), ['Feijão', 'Leite']);
    assert.equal((await p.agir('u1', { acao: 'lista_itens', lista: 'Mercado', itens: [] }))[0], 400);
  });
});

test('FV8. frase_ler devolve todos os lançamentos (e o primeiro, como antes)', async () => {
  await comBanco(async () => {
    const r = (await p.agir('u1', { acao: 'frase_ler', texto: 'gastei 30 no uber e 50 no mercado' }))[1];
    assert.equal(r.lancamentos.length, 2); assert.equal(r.lancamento.descricao, 'Uber');
  });
});

test('FV9. tela: botão Falar em todas as telas, no service worker e com voz nativa do navegador', () => {
  const ler = (a) => fs.readFileSync(path.join(__dirname, '../../prumo', a), 'utf8');
  assert.match(ler('index.html'), /\/prumo\/falar\.js/);
  assert.match(ler('sw.js'), /\/prumo\/falar\.js/);
  const f = ler('falar.js');
  assert.match(f, /webkitSpeechRecognition/); assert.match(f, /pt-BR/); assert.match(f, /speechSynthesis/);
  for (const a of ['falar_entender', 'lista_itens', 'doc_confirmar', 'assistente_perguntar', 'assistente_confirmar', 'lista_listar']) assert.match(f, new RegExp(`'${a}'`));
  assert.match(f, /Confirmar/);
  assert.match(ler('lancar.js'), /lancamentos/);
});

test('FV10. Início mostra só os lançamentos do mês atual (dono 03/12: "ainda mostra gastos do mês passado")', async () => {
  await comBanco(async () => {
    await p.agir('u1', { acao: 'doc_confirmar', lancamentos: [
      { data: '2026-11-20', descricao: 'Mercado de novembro', valor: 99, tipo: 'despesa', categoria: 'alimentacao', forcar: true },
      { data: '2026-12-01', descricao: 'Padaria de dezembro', valor: 12, tipo: 'despesa', categoria: 'alimentacao', forcar: true }] });
    const r = (await p.agir('u1', { acao: 'painel_resumo' }))[1];
    assert.deepEqual(r.ultimos.map((l) => l.descricao), ['Padaria de dezembro']);
    const nov = (await p.agir('u1', { acao: 'lanc_listar', mes: '2026-11' }))[1];
    assert.deepEqual(nov.lancamentos.map((l) => l.descricao), ['Mercado de novembro']); // histórico só quando escolhe o mês
  });
});
