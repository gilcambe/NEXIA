'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('montar ficha: duplicar treino e tempo estimado de cada treino', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../apps/body-coach/src/pages/coach/components/FichaEditor.tsx'), 'utf8');
  assert.match(src, /data-testid="ficha-duplicar"/);
  assert.match(src, /exercicios: d\.exercicios\.map\(\(e\) => \(\{ \.\.\.e \}\)\)/); // cópia, não o mesmo objeto
  assert.match(src, /minutosDoDia\(d\)/);
});
