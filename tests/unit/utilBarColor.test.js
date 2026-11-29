import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utilBarColor } from '../../src/central/utilBarColor.js';

test('utilBarColor: verde até 70%', () => {
  assert.equal(utilBarColor(0), 'bg-emerald-500');
  assert.equal(utilBarColor(70), 'bg-emerald-500');
  assert.equal(utilBarColor(69.9), 'bg-emerald-500');
});

test('utilBarColor: amarelo acima de 70% até 90%', () => {
  assert.equal(utilBarColor(70.1), 'bg-amber-500');
  assert.equal(utilBarColor(71), 'bg-amber-500');
  assert.equal(utilBarColor(90), 'bg-amber-500');
});

test('utilBarColor: vermelho acima de 90%', () => {
  assert.equal(utilBarColor(90.1), 'bg-red-600');
  assert.equal(utilBarColor(91), 'bg-red-600');
  assert.equal(utilBarColor(100), 'bg-red-600');
});

test('utilBarColor: valor invalido vira 0 (verde)', () => {
  assert.equal(utilBarColor(undefined), 'bg-emerald-500');
  assert.equal(utilBarColor(null), 'bg-emerald-500');
  assert.equal(utilBarColor('abc'), 'bg-emerald-500');
});
