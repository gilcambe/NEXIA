'use strict';
// 2ª leva do compilado (10/12/2026): F15 mês × mês, F30 previsão, F33 fora do padrão, F26 cobrança mais cara, F12 dividir compra.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const A = require('../../netlify/functions/prumo-lib/analise.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const D = (data, valor, categoria, descricao = 'x') => ({ tipo: 'despesa', data, valor, categoria, descricao });

test('F15: compara até o mesmo dia quando o mês está em andamento; fatura fica de fora', () => {
  const l = [D('2026-12-05', 300, 'mercado'), D('2026-12-20', 999, 'mercado'), D('2026-11-04', 200, 'mercado'), D('2026-11-25', 500, 'mercado'), D('2026-12-02', 1000, 'fatura'), D('2026-11-03', 80, 'lazer')];
  const c = A.compararMeses(l, '2026-12', '2026-12-11');
  assert.equal(c.ate_dia, 11); assert.equal(c.total, 300); assert.equal(c.total_anterior, 280);
  const merc = c.categorias.find((x) => x.categoria === 'mercado');
  assert.equal(merc.diferenca, 100); assert.equal(merc.variacao_pct, 50);
  assert.equal(A.compararMeses(l, '2026-11', '2026-12-11').ate_dia, null);
});

test('F30: média dos meses fechados com gasto; menos de 2 meses pede mais dados', () => {
  const l = [D('2026-11-10', 1000, 'mercado'), D('2026-10-10', 800, 'mercado'), D('2026-10-12', 200, 'lazer'), D('2026-12-01', 5000, 'mercado')];
  const p = A.preverProximoMes(l, '2026-12-11');
  assert.equal(p.proximo_mes, '2027-01'); assert.equal(p.meses_usados, 2); assert.equal(p.total, 1000);
  assert.equal(p.categorias[0].categoria, 'mercado'); assert.equal(p.categorias[0].previsto, 900);
  assert.equal(A.preverProximoMes([D('2026-11-10', 1, 'x')], '2026-12-11').total, null);
});

test('F33: compra 2× acima da mediana da categoria (e R$ 50 a mais) aparece; normal não', () => {
  const hist = [D('2026-09-01', 100, 'mercado'), D('2026-10-01', 120, 'mercado'), D('2026-11-01', 110, 'mercado')];
  const f = A.foraDoPadrao([...hist, D('2026-12-05', 400, 'mercado', 'Atacadão'), D('2026-12-06', 130, 'mercado')], '2026-12');
  assert.equal(f.length, 1); assert.equal(f[0].descricao, 'Atacadão'); assert.equal(f[0].normal, 110);
  assert.equal(A.foraDoPadrao([D('2026-11-01', 10, 'cafe'), D('2026-10-01', 10, 'cafe'), D('2026-09-01', 10, 'cafe'), D('2026-12-01', 40, 'cafe')], '2026-12').length, 0); // só R$ 30 a mais
});

test('F26: cobrança fixa que subiu aparece com o custo a mais no ano; valor variável não', () => {
  const s = ['2026-08', '2026-09', '2026-10', '2026-11'].map((m) => D(m + '-10', 39.9, 'assinaturas', 'Streaming X'));
  const r = A.cobrancasMaisCaras([...s, D('2026-12-10', 44.9, 'assinaturas', 'Streaming X')]);
  assert.equal(r.length, 1); assert.equal(r[0].antes, 39.9); assert.equal(r[0].agora, 44.9); assert.equal(r[0].a_mais_no_ano, 60);
  const varia = [D('2026-08-01', 50, 'a', 'Posto'), D('2026-09-01', 90, 'a', 'Posto'), D('2026-10-01', 60, 'a', 'Posto'), D('2026-11-01', 200, 'a', 'Posto')];
  assert.equal(A.cobrancasMaisCaras(varia).length, 0);
});

test('F12 pela ação: dividir compra exige soma igual; original some e as partes ficam com categoria própria', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  const col = b.collection('prumo_users').doc('u').collection('lancamentos');
  await col.doc('orig').set({ id: 'orig', tipo: 'despesa', data: '2026-12-05', valor: 150, categoria: 'alimentacao', descricao: 'Supermercado' });
  const ag = (x) => P.agir('u', x);
  assert.equal((await ag({ acao: 'lanc_dividir', id: 'orig', partes: [{ categoria: 'alimentacao', valor: 100 }, { categoria: 'saude', valor: 40 }] }))[0], 400);
  assert.equal((await ag({ acao: 'lanc_dividir', id: 'orig', partes: [{ categoria: 'alimentacao', valor: 150 }] }))[0], 400);
  const [s, r] = await ag({ acao: 'lanc_dividir', id: 'orig', partes: [{ categoria: 'alimentacao', valor: '110,50' }, { categoria: 'saude', valor: 39.5 }] });
  assert.equal(s, 200, JSON.stringify(r)); assert.equal(r.ids.length, 2);
  const docs = (await col.get()).docs.map((x) => x.data());
  assert.equal(docs.length, 2); assert.ok(!docs.some((x) => x.id === 'orig'));
  assert.deepEqual(docs.map((x) => x.categoria).sort(), ['alimentacao', 'saude']);
  assert.equal(docs.reduce((t, x) => t + x.valor, 0), 150);
  assert.ok(docs.every((x) => x.dividido_de && x.dividido_de.id === 'orig' && /parte \d\/2/.test(x.descricao)));
  const [s2, an] = await ag({ acao: 'analise_mes' });
  assert.equal(s2, 200); assert.equal(an.comparativo.total, 150); assert.ok(Array.isArray(an.mais_caras));
});

test('tela Análise ligada: aba, atalho no Mês e botão dividir na lista', () => {
  const raiz = path.join(__dirname, '..', '..', 'prumo');
  assert.match(fs.readFileSync(path.join(raiz, 'analise.js'), 'utf8'), /MB\.telas\.analise/);
  assert.match(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), /data-aba="analise"/);
  assert.match(fs.readFileSync(path.join(raiz, 'mes.js'), 'utf8'), /\['analise'/);
  assert.match(fs.readFileSync(path.join(raiz, 'documentos.js'), 'utf8'), /lanc_dividir/);
});
