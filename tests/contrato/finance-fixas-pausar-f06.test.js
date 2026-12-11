'use strict';
// F06 (10/12/2026): contas fixas com pausar/reativar e prévia do próximo mês. A pausada fica em fixas_pausadas:
// não vira previsto na rotina diária nem entra nas contas; reativar volta a gerar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

function preparar() {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-10T12:00:00Z');
  return (x) => P.agir('u', x);
}
const previstosDe = async (A, mes) => (await A({ acao: 'lanc_listar', mes }))[1].lancamentos.filter((l) => l.origem === 'recorrencia').map((l) => l.descricao).sort();

test('F06: fixa pausada não gera previsto; reativar volta a gerar', async () => {
  const A = preparar();
  assert.equal((await A({ acao: 'orcamento_salvar', fixas: [{ nome: 'Internet', valor: 99.9, dia: 20 }], fixas_pausadas: [{ nome: 'Academia', valor: 120, dia: 25 }] }))[0], 200);
  const [, r] = await A({ acao: 'orcamento_resumo', mes: '2026-12' });
  assert.deepEqual(r.orcamento.fixas_pausadas, [{ nome: 'Academia', valor: 120, dia: 25 }], 'pausada fica guardada');
  assert.equal(r.fixas, 99.9, 'pausada não entra no total de fixas');
  await A({ acao: 'rotina_automatica' });
  assert.deepEqual(await previstosDe(A, '2026-12'), ['Internet']);

  // Reativar (a tela move de fixas_pausadas para fixas).
  await A({ acao: 'orcamento_salvar', fixas: [{ nome: 'Internet', valor: 99.9, dia: 20 }, { nome: 'Academia', valor: 120, dia: 25 }], fixas_pausadas: [] });
  P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  await A({ acao: 'rotina_automatica' });
  assert.deepEqual(await previstosDe(A, '2026-12'), ['Academia', 'Internet']);
});

test('F06: valor inválido na pausada é recusado como na ativa', async () => {
  const A = preparar();
  assert.equal((await A({ acao: 'orcamento_salvar', fixas: [], fixas_pausadas: [{ nome: 'X', valor: -1 }] }))[0], 400);
});

test('F06: tela tem pausar, reativar, apagar a pausada e a prévia do próximo mês', () => {
  const s = fs.readFileSync(path.join(__dirname, '../../prumo/orcamento.js'), 'utf8');
  for (const t of [/data-pausar=/, /data-reativar=/, /data-apagar-pausada=/, /Prévia de /, /fixas_pausadas/]) assert.match(s, t);
});
