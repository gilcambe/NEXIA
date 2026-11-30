'use strict';
// #2848: contadores de uso por provedor (pedidos, tokens, 429) gravados no D1
// com chave composta "provedor:AAAA-MM-DD". O teste soma e lê de volta.
const test = require('node:test');
const assert = require('node:assert');
const { createD1Storage } = require('../../src/utils/d1Storage');
const { createUso } = require('../../nexia-ai/model-router/cota');

test('incrementUsage grava em D1 e getUsage lê os incrementos', async () => {
  const st = createD1Storage();
  const date = '2026-01-02';
  await st.incrementUsage('gemini', { requests: 2, tokens: 100, errors: 1 }, date);
  await st.incrementUsage('gemini', { requests: 1, tokens: 50 }, date);
  const row = await st.getUsage('gemini', date);
  assert.deepStrictEqual(row, { providerId: 'gemini', date, requests: 3, tokens: 150, errors: 1 });
  // chave composta usada na tabela
  const doc = await st.run(['ia_cota/uso/gemini:' + date]);
  assert.ok(doc.get('ia_cota/uso/gemini:' + date));
});

test('createUso soma delta e junta com o que está no D1', () => {
  const u = createUso({ agora: () => Date.parse('2026-01-02T10:00:00Z') });
  u.incrementUsage('groq', { requests: 1, tokens: 10 });
  assert.deepStrictEqual(u.getUsage('groq'), { requests: 1, tokens: 10, errors: 0 });
  const out = u.juntar({ 'groq:2026-01-02': { requests: 4, tokens: 40, errors: 2 } });
  assert.deepStrictEqual(out['groq:2026-01-02'], { requests: 5, tokens: 50, errors: 2 });
});
