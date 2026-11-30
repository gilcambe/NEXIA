'use strict';
// Contrato (dono 29/11, comparação com o app "Meu Assessor"): LANÇAR POR FRASE OU VOZ, sem IA paga e sem biblioteca nova.
// A pessoa escreve ou FALA "Gastei R$ 42 no almoço" e o app preenche o "Digitar rápido" sozinho; ela confere e toca Gravar.
//
// 1) NOVO módulo netlify/functions/prumo-lib/frase.js (CommonJS), exporta { interpretarFrase, agirFrase }.
//    interpretarFrase(texto, hoje) — hoje = 'AAAA-MM-DD'. Sem rede, sem IA, só regras:
//    - VALOR: primeiro número da frase. Aceita "R$ 42", "42,50", "1.234,56", "3.500" (ponto de milhar), "23.40" (ponto
//      decimal quando tem 1 ou 2 casas depois do ponto), "2 mil" (= 2000), "42 reais". Número que faz parte de uma data
//      ("05/11", "dia 3") NÃO é valor. Sem valor > 0 => { ok: false, erro } e o erro cita "valor".
//    - TIPO: 'receita' se a frase tem recebi, ganhei, entrou, caiu, vendi, salário/salario, reembolso; senão 'despesa'.
//    - DATA: padrão = hoje. "ontem" = hoje-1; "anteontem" = hoje-2; "dia N" = dia N do mês de hoje (se N for depois de hoje,
//      é do mês passado); "DD/MM" = esse dia no ano de hoje (se cair depois de hoje, ano passado).
//    - CATEGORIA (uma de CATEGORIAS_KF de prumo-lib/documentos.js), por palavra inteira, sem acento e sem maiúscula:
//      alimentacao: almoco, almocei, jantar, jantei, lanche, cafe, padaria, mercado, supermercado, restaurante, ifood, pizza, acougue, feira
//      transporte: uber, 99, taxi, gasolina, combustivel, onibus, metro, estacionamento, pedagio
//      moradia: aluguel, luz, energia, agua, condominio, internet, gas
//      saude: farmacia, remedio, medico, dentista, consulta, exame, hospital
//      educacao: escola, curso, faculdade, livro, livros
//      lazer: cinema, show, bar, cerveja, viagem, passeio
//      assinaturas: netflix, spotify, assinatura, prime, disney
//      compras: roupa, roupas, sapato, tenis, shopping, presente
//      impostos: ipva, iptu, imposto, darf
//      Receita sem outra categoria => 'renda'. Nada encontrado => 'outros'.
//    - DESCRIÇÃO: a frase SEM o valor (com "R$", "reais", "mil"), SEM as palavras de data (hoje, ontem, anteontem, "dia N",
//      "DD/MM") e SEM os verbos gastei, paguei, comprei, recebi, ganhei, entrou, caiu, vendi; depois tira do COMEÇO as
//      palavras no, na, nos, nas, em, de, do, da, com, o, a, um, uma, pra, para (repetindo); junta espaços; 1ª letra
//      maiúscula; até 80 caracteres. Se sobrar vazio, usa o texto original aparado.
//    Devolve { ok: true, lancamento: { data, descricao, valor, tipo, categoria } } (valor com 2 casas, número positivo).
//    agirFrase(acao, body, ctx): só responde a acao 'frase_ler' (outras => null). Usa ctx.agoraIso.slice(0, 10) como hoje.
//    Texto vazio ou > 300 caracteres => [400, { error }]. Certo => [200, { ok: true, lancamento }]. NÃO grava nada.
//    Ligar em prumo-lib/extra.js igual às outras: const fr = await require('./frase').agirFrase(acao, body, c); if (fr) return fr;
//
// 2) TELA prumo/lancar.js, função digitar(): no topo da folha, campo id="kl-frase" (placeholder com o exemplo
//    "Gastei R$ 42 no almoço") e botão id="kl-mic" com microfone. O botão só aparece se o navegador tem
//    window.SpeechRecognition ou window.webkitSpeechRecognition (nativo do navegador, grátis); lang 'pt-BR'; o texto falado
//    vai para #kl-frase. Ao apertar Enter em #kl-frase (ou ao terminar de falar) chama MB.api('frase_ler', { texto }) e
//    preenche #kl-v (valor com vírgula), #kl-d, #kl-dt, #kl-c e o botão de tipo (despesa/receita). Erro aparece em #kl-msg.
//    Não grava sozinho: a pessoa confere e toca Gravar (fluxo atual com doc_confirmar continua igual).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../../netlify/functions/prumo-lib/frase');
const { CATEGORIAS_KF } = require('../../netlify/functions/prumo-lib/documentos');

const HOJE = '2026-11-29';
const L = (t) => { const r = F.interpretarFrase(t, HOJE); assert.equal(r.ok, true, t + ' => ' + JSON.stringify(r)); return r.lancamento; };

test('frases comuns viram lançamento certo', () => {
  assert.deepEqual(L('Gastei R$ 42 no almoço'), { data: HOJE, descricao: 'Almoço', valor: 42, tipo: 'despesa', categoria: 'alimentacao' });
  assert.deepEqual(L('paguei 150,90 de luz ontem'), { data: '2026-11-28', descricao: 'Luz', valor: 150.9, tipo: 'despesa', categoria: 'moradia' });
  assert.deepEqual(L('recebi 3.500 de salário'), { data: HOJE, descricao: 'Salário', valor: 3500, tipo: 'receita', categoria: 'renda' });
  assert.deepEqual(L('uber 23,40'), { data: HOJE, descricao: 'Uber', valor: 23.4, tipo: 'despesa', categoria: 'transporte' });
  assert.deepEqual(L('comprei remédio na farmácia 37,80 dia 3'), { data: '2026-11-03', descricao: 'Remédio na farmácia', valor: 37.8, tipo: 'despesa', categoria: 'saude' });
  assert.deepEqual(L('netflix 55,90 05/11'), { data: '2026-11-05', descricao: 'Netflix', valor: 55.9, tipo: 'despesa', categoria: 'assinaturas' });
  assert.deepEqual(L('2 mil de aluguel'), { data: HOJE, descricao: 'Aluguel', valor: 2000, tipo: 'despesa', categoria: 'moradia' });
});

test('valores, datas e casos de borda', () => {
  assert.equal(L('gasolina 1.234,56').valor, 1234.56);
  assert.equal(L('cinema 23.40').valor, 23.4);
  assert.equal(L('padaria 12 reais anteontem').data, '2026-11-27');
  assert.equal(L('mercado 300 dia 30').data, '2026-10-30', 'dia depois de hoje = mês passado');
  assert.equal(L('presente 80 20/12').data, '2025-12-20', 'DD/MM depois de hoje = ano passado');
  assert.equal(L('vendi a bicicleta por 900').tipo, 'receita');
  assert.equal(L('vendi a bicicleta por 900').categoria, 'renda');
  assert.equal(L('coisa qualquer 10').categoria, 'outros');
  for (const t of ['Gastei R$ 42 no almoço', 'recebi 3.500 de salário', 'coisa qualquer 10']) assert.ok(CATEGORIAS_KF.includes(L(t).categoria));
  const sem = F.interpretarFrase('almoço com a equipe', HOJE);
  assert.equal(sem.ok, false); assert.match(sem.erro, /valor/i);
  assert.equal(F.interpretarFrase('almoço 05/11', HOJE).ok, false, 'número de data não é valor');
});

test('ação frase_ler: só lê, não grava', async () => {
  const gravou = [];
  const ctx = { agoraIso: '2026-11-29T15:00:00.000Z', base: { collection: () => ({ doc: () => ({ set: async (v) => gravou.push(v) }) }) } };
  assert.equal(await F.agirFrase('outra_acao', {}, ctx), null);
  const [s, r] = await F.agirFrase('frase_ler', { texto: 'Gastei R$ 42 no almoço' }, ctx);
  assert.equal(s, 200); assert.equal(r.lancamento.valor, 42); assert.equal(r.lancamento.data, HOJE);
  assert.equal((await F.agirFrase('frase_ler', { texto: '' }, ctx))[0], 400);
  assert.equal((await F.agirFrase('frase_ler', { texto: 'x'.repeat(301) }, ctx))[0], 400);
  assert.equal(gravou.length, 0);
  // 22h30 em Brasília = 01h30 UTC do dia seguinte: "hoje" continua sendo o dia de Brasília.
  const [, noite] = await F.agirFrase('frase_ler', { texto: 'pizza 60' }, { ...ctx, agoraIso: '2026-11-30T01:30:00.000Z' });
  assert.equal(noite.lancamento.data, '2026-11-29');
  const extra = fs.readFileSync(path.join(__dirname, '../../netlify/functions/prumo-lib/extra.js'), 'utf8');
  assert.match(extra, /require\('\.\/frase'\)\.agirFrase\(acao, body, c\)/);
});

test('tela: campo de frase e microfone no Digitar rápido', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../prumo/lancar.js'), 'utf8');
  assert.match(s, /id="kl-frase"/);
  assert.match(s, /Gastei R\$ 42 no almoço/);
  assert.match(s, /id="kl-mic"/);
  assert.match(s, /webkitSpeechRecognition/);
  assert.match(s, /SpeechRecognition/);
  assert.match(s, /pt-BR/);
  assert.match(s, /MB\.api\('frase_ler'/);
  assert.match(s, /doc_confirmar/, 'gravar continua pelo fluxo atual');
  assert.doesNotMatch(s, /<script[^>]+src=["']https?:/i, 'sem biblioteca externa');
});
