'use strict';
// 12/12/2026: Body Coach e Finance não entram sozinhos por PR que não é da conta do dono sem revisão da Claude.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const yml = fs.readFileSync(path.join(__dirname, '../../.github/workflows/auto-merge.yml'), 'utf8');

test('o merge exige claude-revisou/dono-aprovou para Body Coach e Finance', () => {
  assert.match(yml, /claude-revisou/);
  assert.match(yml, /dono-aprovou/);
  assert.match(yml, /\^\(apps\/body-coach\/\|netlify\/functions\/body-coach\|prumo\//);
  const merge = yml.slice(yml.indexOf('Fazer merge dos PRs prontos'));
  assert.ok(merge.indexOf('revisao-claude') < merge.indexOf('pulls/$n/merge'), 'a trava vem antes do merge');
});

test('o gate de rótulo também trata o Body Coach como área sensível', () => {
  const gate = yml.slice(yml.indexOf('Rotular PRs seguros'), yml.indexOf('Fazer merge dos PRs prontos'));
  assert.match(gate, /apps\/body-coach\//);
});
