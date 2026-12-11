'use strict';
// F71 (3ª leva): radar de voos com o preço que a pessoa anota; aviso abaixo da base; vale usar milhas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const V = require('../../netlify/functions/prumo-lib/voos.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }

test('rota exige código de aeroporto e datas em ordem', () => {
  assert.ok(V.validarRota({ origem: 'Campinas', destino: 'FOR' }).erro);
  assert.ok(V.validarRota({ origem: 'VCP', destino: 'FOR', ida: '2027-01-10', volta: '2027-01-05' }).erro);
  assert.equal(V.validarRota({ origem: 'vcp', destino: 'for' }).item.nome, 'VCP → FOR');
});

test('vale usar milhas pelo valor do milheiro; alerta abaixo da base', () => {
  const r = V.resumoRota({ origem: 'VCP', destino: 'FOR', base_dinheiro: 1500, precos: [{ em: '2026-12-01T10:00:00Z', dinheiro: 1600 }, { em: '2026-12-11T10:00:00Z', dinheiro: 1400, milhas: 40000, taxas: 200 }] }, 25);
  assert.equal(r.alerta, true); assert.match(r.alerta_texto, /1400,00/);
  assert.equal(r.menor_dinheiro, 1400); assert.equal(r.milhas.valor_por_milheiro, 30); assert.equal(r.milhas.vale, true);
  assert.equal(V.resumoRota({ origem: 'A', destino: 'B', precos: [{ em: 'x', dinheiro: 800, milhas: 50000 }] }, 20).milhas.vale, false);
  assert.match(r.links[0].url, /google\.com\/travel\/flights\?q=voos%20de%20VCP%20para%20FOR/);
});

test('ações: salvar rota, anotar preços (alerta), apagar preço e rota; usa o milheiro cadastrado', async () => {
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z');
  await b.collection('prumo_users').doc('u').collection('pontos').doc('s').set({ programa: 'Smiles', saldo: 50000, valor_milheiro: 22 });
  const A = (x) => P.agir('u', x);
  const [, r] = await A({ acao: 'voo_rota_salvar', origem: 'GRU', destino: 'FOR', nome: 'Réveillon', base_dinheiro: 2000, programa: 'Smiles' });
  assert.equal((await A({ acao: 'voo_preco_anotar', id: r.id }))[0], 400);
  const [, p1] = await A({ acao: 'voo_preco_anotar', id: r.id, dinheiro: '1.850,00', milhas: 60000, taxas: 150, onde: 'Smiles' });
  assert.equal(p1.alerta, true);
  const [, l] = await A({ acao: 'voos_listar' });
  assert.equal(l.rotas[0].nome, 'Réveillon'); assert.equal(l.rotas[0].milhas.referencia, 22); assert.equal(l.rotas[0].historico.length, 1);
  await A({ acao: 'voo_rota_salvar', id: r.id, origem: 'GRU', destino: 'FOR', nome: 'Réveillon 2027', base_dinheiro: 1800 });
  const [, l2] = await A({ acao: 'voos_listar' });
  assert.equal(l2.rotas[0].nome, 'Réveillon 2027'); assert.equal(l2.rotas[0].historico.length, 1, 'editar não apaga o histórico');
  await A({ acao: 'voo_preco_apagar', id: r.id, em: l2.rotas[0].historico[0].em });
  assert.equal((await A({ acao: 'voos_listar' }))[1].rotas[0].historico.length, 0);
  await A({ acao: 'voo_rota_apagar', id: r.id });
  assert.equal((await A({ acao: 'voos_listar' }))[1].rotas.length, 0);
  assert.ok(require('../../netlify/functions/prumo-lib/ajuda').COLECOES.includes('voos_rotas'));
});

test('tela Radar de voos ligada em Benefícios', () => {
  const raiz = path.join(__dirname, '..', '..', 'prumo');
  assert.match(fs.readFileSync(path.join(raiz, 'voos.js'), 'utf8'), /MB\.telas\.voos/);
  assert.match(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), /data-aba="voos"/);
  assert.match(fs.readFileSync(path.join(raiz, 'beneficios.js'), 'utf8'), /\['voos'/);
});
