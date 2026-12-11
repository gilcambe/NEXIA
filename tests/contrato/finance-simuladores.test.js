'use strict';
// 2ª leva do compilado (10/12/2026): simuladores F22, F56, F34, F24/F54, F49 — contas com números conhecidos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const S = require('../../netlify/functions/prumo-lib/simuladores.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col, _d: d }; }

test('F22: sem juros parcelado compensa; com juros altos, à vista', () => {
  const semJuros = S.parceladoVsVista({ avista: 1000, parcela: 100, parcelas: 10, rendimento_mes_pct: 1 });
  assert.equal(semJuros.melhor, 'parcelado'); assert.equal(semJuros.juros_mes_pct, 0); assert.equal(semJuros.a_mais, 0);
  const caro = S.parceladoVsVista({ avista: 1000, parcela: 120, parcelas: 10, rendimento_mes_pct: 0.8 });
  assert.equal(caro.melhor, 'avista'); assert.equal(caro.a_mais, 200);
  assert.ok(caro.juros_mes_pct > 3 && caro.juros_mes_pct < 3.6, String(caro.juros_mes_pct));
  assert.ok(S.parceladoVsVista({ avista: 0 }).erro);
});

test('F56: Price confere (10.000 a 2% em 12x ≈ 945,60) e tarifa aumenta o CET', () => {
  const a = S.emprestimo({ valor: 10000, taxa_mes_pct: 2, parcelas: 12 });
  assert.equal(a.parcela, 945.6); assert.equal(a.cet_mes_pct, 2);
  const b = S.emprestimo({ valor: 10000, taxa_mes_pct: 2, parcelas: 12, tarifas: 500 });
  assert.ok(b.cet_mes_pct > 2.7); assert.ok(Math.abs(b.total_pago - (945.6 * 12 + 500)) < 0.1);
  const c = S.compararEmprestimos([{ nome: 'A', valor: 10000, taxa_mes_pct: 3, parcelas: 12 }, { nome: 'B', valor: 10000, taxa_mes_pct: 2, parcelas: 12 }, { valor: '' }]);
  assert.equal(c.mais_barata.nome, 'B'); assert.equal(c.erros, 1);
});
function r(n) { return Math.round(n * 100) / 100; }

test('F34: carro à vista com IPVA 4% e gastos fixos; cabe ou não na sobra', () => {
  const d = S.decisaoGrande({ preco: 60000, entrada: 60000, seguro_ano: 2400, manutencao_ano: 1200, combustivel_mes: 400, sobra_mes_hoje: 1000 });
  assert.equal(d.parcela, 0); assert.equal(d.ipva_mes, 200); assert.equal(d.custo_mes, 200 + 200 + 100 + 400);
  assert.equal(d.cabe, true); assert.equal(d.sobra_depois, 100); assert.equal(d.custo_12_meses, 60000 + 900 * 12);
  const f = S.decisaoGrande({ preco: 60000, entrada: 10000, taxa_mes_pct: 2, parcelas: 48, sobra_mes_hoje: 1000 });
  assert.ok(f.parcela > 1600); assert.equal(f.cabe, false);
});

test('F24/F54 e F49 pela ação: troco com despesas reais (sem fatura) e renda extra com valor da hora salvo', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  const L = b.collection('prumo_users').doc('u').collection('lancamentos');
  await L.doc('1').set({ tipo: 'despesa', valor: 12.3, data: '2026-12-01', categoria: 'mercado' }); // troco 0,70
  await L.doc('2').set({ tipo: 'despesa', valor: 9.9, data: '2026-11-01', categoria: 'lazer' }); // 0,10
  await L.doc('3').set({ tipo: 'despesa', valor: 500.5, data: '2026-12-02', categoria: 'fatura' }); // fora
  await L.doc('4').set({ tipo: 'despesa', valor: 3.5, data: '2026-08-01', categoria: 'lazer' }); // > 90 dias
  await L.doc('5').set({ tipo: 'receita', valor: 1.5, data: '2026-12-01' }); // fora
  const [s, t] = await P.agir('u', { acao: 'simulador', tipo: 'troco', passo: 1 });
  assert.equal(s, 200); assert.equal(t.compras, 2); assert.equal(t.troco_3_meses, 0.8);
  const [, t5] = await P.agir('u', { acao: 'simulador', tipo: 'troco', passo: 5 });
  assert.equal(t5.troco_3_meses, 2.8);
  await b.collection('prumo_users').doc('u').collection('config').doc('horas').set({ valor_hora_padrao: 80 });
  const [, re] = await P.agir('u', { acao: 'simulador', tipo: 'renda_extra', horas_semana: 5 });
  assert.equal(re.por_semana, 400); assert.equal(re.por_ano, 20800);
  assert.equal((await P.agir('u', { acao: 'simulador', tipo: 'xyz' }))[0], 400);
  assert.equal((await P.agir('u', { acao: 'simulador', tipo: 'parcelado', avista: '1.000,00', parcela: '100', parcelas: '10' }))[0], 200);
});

test('tela Simuladores ligada: aba, atalho no Mês e aviso de não recomendação', () => {
  const raiz = path.join(__dirname, '..', '..', 'prumo');
  const tela = fs.readFileSync(path.join(raiz, 'simuladores.js'), 'utf8');
  assert.match(tela, /MB\.telas\.simuladores/); assert.match(tela, /Não são recomendação/);
  assert.match(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), /data-aba="simuladores"/);
  assert.match(fs.readFileSync(path.join(raiz, 'mes.js'), 'utf8'), /\['simuladores'/);
  assert.match(fs.readFileSync(path.join(raiz, 'app.js'), 'utf8'), /simuladores: 'mes'/);
});
