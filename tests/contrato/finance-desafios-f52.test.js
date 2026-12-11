'use strict';
// F52 (3ª leva do compilado): desafio de economia com prêmio escolhido pela pessoa; progresso pelos lançamentos reais.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const D = require('../../netlify/functions/prumo-lib/desafios.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const G = (data, valor, categoria = 'lazer') => ({ tipo: 'despesa', data, valor, categoria });

test('economizar: compara com a média por dia dos 90 dias antes', () => {
  const ref = Array.from({ length: 90 }, (_, k) => G(new Date(Date.parse('2026-11-01T12:00:00Z') - (k + 1) * 86400000).toISOString().slice(0, 10), 30));
  const d = { tipo: 'economizar', meta: 300, dias: 30, inicio: '2026-11-01' };
  const p = D.progresso(d, [...ref, G('2026-11-05', 200)], '2026-11-20'); // 20 dias × 30 = 600 normal; gastou 200
  assert.equal(p.dias_passados, 20); assert.equal(p.status, 'andando'); assert.equal(p.pct, 133);
  assert.equal(D.progresso(d, [...ref, G('2026-11-05', 200)], '2026-12-05').status, 'ganhou');
  assert.equal(D.progresso(d, [...ref, G('2026-11-05', 900)], '2026-12-05').status, 'nao_deu');
});

test('teto na categoria: passou do teto já é "não deu"; outra categoria e fatura não contam', () => {
  const d = { tipo: 'teto_categoria', meta: 200, dias: 30, inicio: '2026-12-01', categoria: 'lazer' };
  const p = D.progresso(d, [G('2026-12-02', 150), G('2026-12-03', 500, 'moradia'), { tipo: 'despesa', categoria: 'fatura', valor: 999, data: '2026-12-04' }], '2026-12-11');
  assert.equal(p.gasto, 150); assert.equal(p.status, 'andando'); assert.equal(p.pct, 75);
  assert.equal(D.progresso(d, [G('2026-12-02', 250)], '2026-12-11').status, 'nao_deu');
});

test('dias sem gastar na categoria', () => {
  const d = { tipo: 'dias_sem', meta: 7, dias: 10, inicio: '2026-12-01', categoria: 'alimentacao' };
  const p = D.progresso(d, [G('2026-12-02', 40, 'alimentacao'), G('2026-12-02', 10, 'alimentacao'), G('2026-12-05', 30, 'alimentacao')], '2026-12-10');
  assert.equal(p.dias_passados, 10); assert.equal(p.status, 'ganhou'); assert.match(p.frase, /^8 dia/);
  assert.match(D.progresso(d, ['01', '02', '03', '04'].map((x) => G('2026-12-' + x, 5, 'alimentacao')), '2026-12-05').frase, /já não dá/);
});

test('ações: criar, editar, listar com progresso, encerrar e apagar; validações', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  const A = (x) => P.agir('u', x);
  assert.equal((await A({ acao: 'desafio_salvar', tipo: 'teto_categoria', meta: 100 }))[0], 400); // sem categoria
  assert.equal((await A({ acao: 'desafio_salvar', tipo: 'dias_sem', meta: 40, dias: 30, categoria: 'lazer' }))[0], 400);
  const [s, r] = await A({ acao: 'desafio_salvar', tipo: 'economizar', meta: '500', premio: 'Jantar' });
  assert.equal(s, 200);
  const [, l] = await A({ acao: 'desafio_listar' });
  assert.equal(l.itens[0].inicio, '2026-12-11'); assert.equal(l.itens[0].dias, 30); assert.equal(l.itens[0].premio, 'Jantar'); assert.equal(l.itens[0].progresso.status, 'andando');
  await A({ acao: 'desafio_salvar', id: r.id, tipo: 'economizar', meta: 500, desistiu: true });
  assert.equal((await A({ acao: 'desafio_listar' }))[1].itens[0].progresso.status, 'desistiu');
  await A({ acao: 'desafio_apagar', id: r.id });
  assert.equal((await A({ acao: 'desafio_listar' }))[1].itens.length, 0);
  assert.ok(require('../../netlify/functions/prumo-lib/ajuda').COLECOES.includes('desafios'));
});

test('tela Desafios ligada no Mês', () => {
  const raiz = path.join(__dirname, '..', '..', 'prumo');
  assert.match(fs.readFileSync(path.join(raiz, 'desafios.js'), 'utf8'), /MB\.telas\.desafios/);
  assert.match(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), /data-aba="desafios"/);
  assert.match(fs.readFileSync(path.join(raiz, 'mes.js'), 'utf8'), /\['desafios'/);
});
