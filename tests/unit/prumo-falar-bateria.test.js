'use strict';
// Dono 03/12: "arroz à lista de compras" deu "Não entendi" — "isso não pode acontecer".
// Bateria permanente de frases do jeito que se fala (e do jeito que o reconhecimento de voz escreve: sem acento,
// com crase, sem vírgula, maiúscula, ponto final). Cada frase tem que ir para o lugar certo.
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../../netlify/functions/prumo-lib/falar');
const HOJE = '2026-12-03';
const um = (t) => { const r = V.entenderFala(t, HOJE); assert.equal(r.length, 1, `${t} => ${JSON.stringify(r)}`); return r[0]; };
const itens = (p) => (p.itens || []).map((i) => i.nome.toLowerCase());

const LISTA = [
  ['arroz à lista de compras', ['arroz']], ['arroz a lista de compras', ['arroz']], ['Arroz na lista.', ['arroz']],
  ['arroz pra lista', ['arroz']], ['arroz para a lista do mercado', ['arroz']], ['põe arroz na lista', ['arroz']],
  ['poe arroz na lista', ['arroz']], ['coloca arroz feijão e leite na lista', null], ['Coloca arroz, feijão e leite na lista do mercado', ['arroz', 'feijão', 'leite']],
  ['adiciona arroz', ['arroz']], ['adicionar arroz e feijão', ['arroz', 'feijão']], ['adicione 2 kg de arroz à lista', ['arroz']],
  ['Adiciona arroz a lista', ['arroz']], ['adiciona arroz à lista de compras', ['arroz']], ['adicionar arroz na lista de compras', ['arroz']],
  ['compra arroz', ['arroz']], ['comprar arroz', ['arroz']], ['comprar leite e pão', ['leite', 'pão']], ['compre ovos', ['ovos']],
  ['lista de compras arroz', ['arroz']], ['lista: arroz, feijão', ['arroz', 'feijão']], ['na lista coloca café', ['café']],
  ['inclui sabão em pó na lista', ['sabão em pó']], ['bota detergente', ['detergente']], ['bota aí detergente', ['detergente']],
  ['anota aí açúcar', ['açúcar']], ['anota acucar', ['acucar']], ['preciso de arroz', ['arroz']], ['preciso comprar pão', ['pão']],
  ['falta arroz', ['arroz']], ['tá faltando café', ['café']], ['ta faltando cafe', ['cafe']], ['acabou o papel higiênico', ['papel higiênico']],
  ['acabou o cafe', ['cafe']], ['me lembra de comprar ovos', ['ovos']], ['colocar na lista arroz', ['arroz']],
  ['Arroz, feijão e óleo na lista', ['arroz', 'feijão', 'óleo']], ['coloca 2 leites na lista do mercado', ['leites']],
  ['põe uma dúzia de ovos na lista da feira', ['ovos']], ['coloca banana na lista da feira', ['banana']], ['adiciona fralda na lista', ['fralda']],
];
test('BAT1. lista de compras: pôr itens, do jeito que se fala', () => {
  for (const [frase, esperado] of LISTA) {
    const p = um(frase);
    assert.equal(p.tipo, 'lista', frase + ' => ' + JSON.stringify(p));
    assert.equal(p.acao, 'adicionar', frase);
    if (esperado) assert.deepEqual(itens(p), esperado, frase);
  }
  assert.equal(um('põe uma dúzia de ovos na lista da feira').lista, 'Feira');
  assert.equal(um('arroz à lista de compras').lista, 'Mercado'); // sem nome = lista Mercado (ou a última usada)
  assert.equal(V.entenderFala('arroz na lista', HOJE, 'Farmácia')[0].lista, 'Farmácia');
});

test('BAT2. lista: tirar, limpar comprados e ler', () => {
  for (const f of ['tira arroz', 'tira o arroz da lista', 'remove o feijão da lista', 'remover arroz da lista do mercado', 'apaga arroz da lista', 'risca o arroz']) assert.equal(um(f).acao, 'remover', f);
  for (const f of ['limpa os comprados', 'limpar comprados da lista', 'tira os comprados']) assert.equal(um(f).acao, 'limpar', f);
  for (const f of ['o que tem na lista', 'o que falta na lista do mercado?', 'mostra a lista', 'minha lista', 'lista de compras', 'ler a lista', 'abre a lista']) assert.equal(um(f).acao, 'ler', f);
});

const GASTO = [
  ['gastei 42 no almoço', 42, 'alimentacao'], ['Gastei R$ 42,50 no almoço.', 42.5, 'alimentacao'], ['gastei quarenta e dois reais no almoco', 42, 'alimentacao'],
  ['paguei 30 de gasolina', 30, 'transporte'], ['uber 23,40', 23.4, 'transporte'], ['comprei arroz por 25', 25, 'outros'],
  ['gastei 25 no arroz', 25, 'outros'], ['mercado 150', 150, 'alimentacao'], ['farmacia 37,80', 37.8, 'saude'],
  ['paguei a conta de luz 180', 180, 'moradia'], ['pix de 50 pra maria', 50, 'outros'], ['ifood 60 reais', 60, 'alimentacao'],
  ['gastei cem reais no mercado', 100, 'alimentacao'], ['gastei 2 mil no aluguel', 2000, 'moradia'], ['paguei a netflix 55,90', 55.9, 'assinaturas'],
];
test('BAT3. gastos', () => {
  for (const [f, v, c] of GASTO) {
    const p = um(f); assert.equal(p.tipo, 'lancamentos', f + ' => ' + JSON.stringify(p));
    assert.equal(p.lancamentos[0].valor, v, f); assert.equal(p.lancamentos[0].tipo, 'despesa', f); assert.equal(p.lancamentos[0].categoria, c, f);
  }
});

test('BAT4. entradas', () => {
  for (const [f, v] of [['recebi 500 do freela', 500], ['recebi o salário de 3500', 3500], ['caiu 3.500 de salário', 3500], ['entrou 200 de pix', 200], ['ganhei 100 de presente', 100], ['vendi a bicicleta por 800', 800], ['recebi três mil e quinhentos', 3500], ['recebi pix de 200 do joão', 200]]) {
    const p = um(f); assert.equal(p.tipo, 'lancamentos', f); assert.equal(p.lancamentos[0].tipo, 'receita', f); assert.equal(p.lancamentos[0].valor, v, f);
  }
});

test('BAT5. contas a pagar', () => {
  for (const [f, v, d] of [['conta de água de 90 vence dia 15', 90, '2026-12-15'], ['conta de luz 180 vence dia 10', 180, '2026-12-10'], ['boleto da escola de 450 vence 05/12', 450, '2026-12-05'], ['a conta de internet de 99,90 vence amanhã', 99.9, '2026-12-04'], ['fatura do cartão 1.200 vence dia 2', 1200, '2027-01-02']]) {
    const p = um(f); assert.equal(p.tipo, 'conta', f + ' => ' + JSON.stringify(p)); assert.equal(p.conta.valor, v, f); assert.equal(p.conta.vencimento, d, f);
  }
});

test('BAT6. perguntas vão para o assistente', () => {
  for (const f of ['quanto gastei', 'quanto gastei este mês?', 'qual meu saldo', 'quanto tenho', 'posso comprar uma tv de 2 mil?', 'quanto gastei com mercado', 'qual foi minha maior despesa', 'crie um limite de 300 para lazer', 'quanto devo no cartão', 'como estão minhas finanças?']) assert.equal(um(f).tipo, 'pergunta', f);
});

test('BAT7. nunca só "não entendi": palavra solta sem valor vira sugestão de pôr na lista', () => {
  for (const f of ['arroz', 'leite', 'leite e pão', 'Sabão em pó']) { const p = um(f); assert.equal(p.tipo, 'duvida', f); assert.equal(p.sugestao.tipo, 'lista', f); assert.match(V.resumir(p), /Você quer pôr na lista/); }
});

test('BAT8. várias coisas numa frase', () => {
  const r = V.entenderFala('gastei 50 no mercado e coloca leite na lista e recebi 200 de pix', HOJE).map((p) => p.tipo);
  assert.deepEqual(r, ['lancamentos', 'lista', 'lancamentos']);
  assert.deepEqual(V.entenderFala('acabou o café e o açúcar', HOJE).map((p) => itens(p)), [['café', 'açúcar']]);
});
