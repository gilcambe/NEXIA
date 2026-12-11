'use strict';
// F08 (10/12/2026): baixar todos os dados (JSON) e lançamentos em CSV; o app guarda a data da última cópia e avisa
// no Início a cada 7 dias. Sem backup no GitHub Actions: o repositório é público e os artefatos ficariam expostos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const alertaBackup = async (A) => ((await A({ acao: 'painel_resumo' }))[1].alertas || []).find((a) => a.id === 'backup');

test('F08: sem cópia avisa; depois de exportar some; 7 dias depois volta', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  const A = (x) => P.agir('u', x);
  assert.equal(await alertaBackup(A), undefined, 'sem lançamentos não incomoda');
  await A({ acao: 'doc_confirmar', lancamentos: [{ data: '2026-12-05', descricao: 'Mercado', valor: 50, tipo: 'despesa', categoria: 'alimentacao' }] });
  const a1 = await alertaBackup(A);
  assert.ok(a1, 'avisa quem nunca baixou'); assert.equal(a1.aba, 'ajuda');
  const [st, dados] = await A({ acao: 'meus_dados_exportar' });
  assert.equal(st, 200);
  assert.equal(dados.colecoes.lancamentos.length, 1);
  assert.equal(await alertaBackup(A), undefined, 'logo depois da cópia, sem aviso');
  P.deps.agora = () => new Date('2026-12-17T12:00:00Z');
  assert.match((await alertaBackup(A)).texto, /Faz 7 dias/);
});

test('F08: tela Ajuda tem o CSV dos lançamentos', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../prumo/ajuda.js'), 'utf8');
  assert.match(s, /id="aj-csv"/);
  assert.match(s, /kernex-finance-lancamentos\.csv/);
});
