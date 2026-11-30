'use strict';
// Contrato (dono 29/11, comparação com o app "Meu Assessor": relatórios em PDF e Excel). O Finance já baixa o relatório
// anual em planilha (CSV, botão #aj-relatorio em prumo/ajuda.js). Falta o PDF — SEM biblioteca nova (nada de CDN):
//  - prumo/ajuda.js: botão id="aj-relatorio-pdf" com o texto "Relatório em PDF", ao lado do botão da planilha.
//  - Ao tocar: chama MB.api('relatorio_anual', { ano }) (a mesma ação de hoje), abre uma janela (window.open) com uma
//    página HTML simples, fundo branco, título "Kernex Finance — Relatório <ano>", uma tabela por mês
//    (Mês, Receitas, Despesas, Saldo, valores em R$ com toLocaleString('pt-BR')), os totais do ano e uma tabela
//    "Despesas por categoria" (por_categoria, do maior para o menor). Depois chama print() nessa janela
//    (a pessoa escolhe "Salvar como PDF"). Todo texto vindo dos dados passa por esc().
//  - Se o navegador bloquear a janela (window.open devolve null), mostra a mensagem com msg(...) citando "janela".
//  - Função pura exportada no navegador como MB.relatorioHtml(r) (devolve a string HTML), para o teste abaixo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '../../prumo/ajuda.js'), 'utf8');

test('botão de PDF e uso da impressão do navegador', () => {
  assert.match(src, /id="aj-relatorio-pdf"/);
  assert.match(src, /Relatório em PDF/);
  assert.match(src, /window\.open\(/);
  assert.match(src, /\.print\(\)/);
  assert.match(src, /janela/i);
  // iPhone/Safari: a janela precisa abrir no toque, ANTES de esperar o relatorio_anual.
  const clique = src.slice(src.indexOf("'#aj-relatorio-pdf'"));
  assert.ok(clique.indexOf('window.open(') < clique.indexOf("MB.api('relatorio_anual'"), 'window.open antes do await');
  assert.match(src, /id="aj-relatorio"/, 'botão da planilha continua');
  assert.doesNotMatch(src, /https?:\/\/(cdn|unpkg|cdnjs)/i, 'sem biblioteca externa');
});

test('MB.relatorioHtml monta a página do relatório', () => {
  const MB = { api: async () => ({}), telas: {} };
  const ctx = { window: { MB }, MB, document: { head: null, createElement: () => ({ style: {} }) }, console };
  vm.runInNewContext(src, ctx);
  assert.equal(typeof MB.relatorioHtml, 'function');
  const r = { ano: 2026, receitas: 10000, despesas: 4200.5, saldo: 5799.5,
    meses: Array.from({ length: 12 }, (_, i) => ({ mes: `2026-${String(i + 1).padStart(2, '0')}`, receitas: i === 10 ? 10000 : 0, despesas: i === 10 ? 4200.5 : 0, saldo: i === 10 ? 5799.5 : 0 })),
    por_categoria: { lazer: 200.5, moradia: 4000, '<b>x</b>': 0 } };
  const h = MB.relatorioHtml(r);
  assert.match(h, /Kernex Finance — Relatório 2026/);
  assert.match(h, /<table/);
  assert.match(h, /2026-11|nov/i);
  assert.match(h, /10\.000,00/);
  assert.match(h, /4\.200,50/);
  assert.match(h, /Despesas por categoria/);
  assert.ok(h.indexOf('moradia') < h.indexOf('lazer'), 'categoria maior primeiro');
  assert.doesNotMatch(h, /<b>x<\/b>/, 'texto dos dados escapado');
});
