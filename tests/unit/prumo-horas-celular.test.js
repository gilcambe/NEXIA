'use strict';
// 12/12/2026: na tela Horas, Data/Início/Fim em 3 colunas vazava 54px no celular (429px numa tela de 375).
// Data fica numa linha inteira; Início e Fim lado a lado, com colunas que podem encolher.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Horas: data em linha própria e colunas que encolhem no celular', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../prumo/horas.js'), 'utf8');
  assert.ok(!s.includes('grid-template-columns:1fr 1fr 1fr;gap:8px"><div><label>Data'));
  assert.match(s, /grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\);gap:8px"><div style="grid-column:1\/-1"><label>Data<\/label><input id="hm-data"/);
});
