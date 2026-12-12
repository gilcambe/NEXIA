'use strict';
// Painel de acessos no celular: e-mail ocupa a linha inteira (botões vão para baixo) e nada de campo que não grava.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ler = (p) => fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/pages/admin', p), 'utf8');

test('lista de contas: e-mail com largura cheia no celular, sem quebrar letra por letra', () => {
  const s = ler('ContasAcesso.tsx');
  assert.doesNotMatch(s, /className="flex-1 break-all"/);
  assert.match(s, /w-full min-w-0 \[overflow-wrap:anywhere\] sm:w-auto sm:flex-1/);
});

test('regras: sem o campo "grátis para todos" que o servidor não grava (mostrava undefined)', () => {
  const s = ler('RegrasAcesso.tsx');
  assert.doesNotMatch(s, /Dias de acesso grátis para todos/);
  assert.doesNotMatch(s, /gratis: Number\(gratis\)/);
});
