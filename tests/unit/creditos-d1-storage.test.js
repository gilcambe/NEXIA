'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createUso } = require('../../nexia-ai/model-router/cota');
const { createD1Storage } = require('../../src/utils/d1Storage');

const HOJE = Date.parse('2026-11-01T12:00:00Z');

test('d1Storage: incrementUsage grava no D1 e getUsage lê os valores', async () => {
  const uso = createUso({ agora: () => HOJE });
  const storage = createD1Storage();

  uso.incrementUsage('groq', { requests: 1, tokens: 100 });
  uso.incrementUsage('groq', { requests: 1, tokens: 150, errors: 1 });

  const atual = (await storage.doc('ia_cota/uso'));
  const gravado = uso.juntar(atual && atual.fields && atual.fields.uso);
  await storage.setDoc('ia_cota/uso', gravado);

  const salvo = await storage.doc('ia_cota/uso');
  assert.ok(salvo && salvo.fields && salvo.fields.uso, 'uso gravado no D1');

  const uso2 = createUso({ agora: () => HOJE });
  uso2.importar(salvo.fields.uso);
  assert.deepEqual(uso2.getUsage('groq', '2026-11-01'), { requests: 2, tokens: 250, errors: 1 });
});
