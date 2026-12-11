'use strict';
// 3ª leva do compilado: F41 comparar, F51 afiliado (conta do Body Coach), F42 habitual em oferta, F40 cashback perdido,
// F43 cupons sem vencidos, F72 empilhar, F46 promoções do cartão.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../netlify/functions/prumo.js');
const K = require('../../netlify/functions/prumo-lib/comprar.js');
function banco() { const d = new Map(); const col = (c) => ({ doc: (id) => ({ collection: (n) => col(`${c}/${id}/${n}`), set: async (v) => { d.set(`${c}/${id}`, v); }, get: async () => { const v = d.get(`${c}/${id}`); return { exists: !!v, data: () => v }; }, delete: async () => { d.delete(`${c}/${id}`); } }), get: async () => ({ docs: [...d.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }), where() { return this; }, orderBy() { return this; }, limit() { return this; } }); return { collection: col }; }
const FEED = { ofertas: [
  { id: '1', loja: 'shopee', titulo: 'Creatina Monohidratada 300g Pura', preco: 59.9, preco_antigo: 99, desconto: 40, link: 'https://s.shopee.com.br/a', categoria: 'suplementos' },
  { id: '2', loja: 'shopee', titulo: 'Creatina Monohidratada 1kg', preco: 139, link: 'https://s.shopee.com.br/b', categoria: 'suplementos' },
  { id: '3', loja: 'shopee', titulo: 'Fone Bluetooth', preco: 50, link: 'javascript:alert(1)', categoria: 'fones' }] };
const fetchFeed = async (url) => ({ ok: /achados-nexia/.test(url), status: 200, json: async () => FEED });

test('F51/F41: links com a conta de afiliado do Body Coach (ML matt_word/matt_tool e tag da Amazon)', () => {
  const loja = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/lib/ferramentas/loja.ts'), 'utf8');
  assert.ok(loja.includes(`'${K.AFILIADOS.mercadolivre}'`) && loja.includes(`'${K.AFILIADOS.mercadolivreNome}'`) && loja.includes(`'${K.AFILIADOS.amazon}'`), 'mesma conta do Body Coach');
  const l = K.linksDe('creatina 300g');
  assert.match(l[0].url, /^https:\/\/lista\.mercadolivre\.com\.br\/creatina-300g\?matt_word=gildivanbezerra&matt_tool=96374820$/);
  assert.match(l[1].url, /amazon\.com\.br\/s\?k=creatina%20300g&tag=gilcambe-20/);
  assert.equal(l[2].afiliado, false);
});

test('F41: ofertas do robô parecidas, mais baratas primeiro, sem link inseguro', () => {
  const o = K.ofertasParecidas(FEED.ofertas, 'creatina monohidratada');
  assert.deepEqual(o.map((x) => x.preco), [59.9, 139]);
  assert.equal(K.ofertasParecidas(FEED.ofertas, 'fone bluetooth')[0].link, null);
  assert.equal(K.ofertasParecidas(FEED.ofertas, 'whey').length, 0);
});

test('F72: cupom válido + cashback + pontos do melhor cartão; cupom vencido ou abaixo do mínimo não entra', () => {
  const e = K.empilhar({ preco: 200, loja: 'Mercado Livre', cupons: [{ loja: 'mercado livre', codigo: 'A10', desconto: 10, tipo: 'pct', validade: '2026-12-31' }, { loja: 'Mercado Livre', codigo: 'VELHO', desconto: 50, tipo: 'reais', validade: '2026-01-01' }, { loja: 'Mercado Livre', codigo: 'MIN', desconto: 40, tipo: 'reais', minimo: 300 }],
    cashbacks: [{ loja: 'MercadoLivre', app: 'Méliuz', pct: 5 }], cartoes: [{ nome: 'X', pontos_por_real: 2, valor_milheiro: 20 }, { nome: 'Y', pontos_por_real: 1, valor_milheiro: 20 }] }, '2026-12-11');
  assert.equal(e.cupom.codigo, 'A10'); assert.equal(e.pago, 180); assert.equal(e.cashback.valor, 9); assert.equal(e.cartao.nome, 'X'); assert.equal(e.cartao.valor_pontos, 7.2);
  assert.equal(e.ganho_total, 36.2); assert.equal(e.custo_final, 163.8);
});

test('F40 e F42: cashback perdido em loja cadastrada; compra repetida que está no feed', () => {
  const lancs = [{ id: 'a', tipo: 'despesa', descricao: 'NETSHOES*COMPRA', valor: 300, data: '2026-12-01' }, { id: 'b', tipo: 'despesa', descricao: 'Netshoes', valor: 100, data: '2026-12-02', cashback_usado: true }, { id: 'c', tipo: 'despesa', descricao: 'Netshoes', valor: 100, data: '2026-08-01' }];
  const p = K.cashbackPerdido(lancs, [{ loja: 'Netshoes', app: 'Méliuz', pct: 6 }], '2026-12-11');
  assert.equal(p.itens.length, 1); assert.equal(p.total, 18);
  const h = K.habituaisEmOferta([{ tipo: 'despesa', descricao: 'Creatina monohidratada', data: '2026-10-01' }, { tipo: 'despesa', descricao: 'CREATINA MONOHIDRATADA', data: '2026-11-20' }], FEED.ofertas, '2026-12-11');
  assert.equal(h.length, 1); assert.equal(h[0].vezes, 2); assert.equal(h[0].ofertas[0].preco, 59.9);
});

test('ações: salvar/editar/apagar cashback, cupom e promoção; visão com vencido e cliques de afiliado', async () => {
  K._limpar();
  const b = banco(); P.deps.db = () => b; P.deps.agora = () => new Date('2026-12-11T12:00:00Z'); P.deps.fetch = fetchFeed;
  const A = (x) => P.agir('u', x);
  assert.equal((await A({ acao: 'cupom_salvar', loja: 'X' }))[0], 400);
  const [, c1] = await A({ acao: 'cupom_salvar', loja: 'Mercado Livre', codigo: 'meli10', desconto: 10, validade: '2026-12-31', testado: true });
  await A({ acao: 'cupom_salvar', loja: 'Shopee', codigo: 'OLD', desconto: 5, validade: '2026-11-01' });
  const [, cb] = await A({ acao: 'cashback_salvar', loja: 'Amazon', app: 'Inter', pct: '3,5' });
  await A({ acao: 'cashback_salvar', id: cb.id, loja: 'Amazon', app: 'Inter', pct: 4 });
  await A({ acao: 'promo_cartao_salvar', cartao: 'Visa X', descricao: 'Pontos em dobro', ate: '2026-12-15' });
  const [s, r] = await A({ acao: 'comparar_produto', produto: 'creatina monohidratada', preco: 100 });
  assert.equal(s, 200); assert.equal(r.ofertas.length, 2);
  assert.equal(r.lojas[0].cupons[0].codigo, 'MELI10'); assert.equal(r.lojas[1].cashback.pct, 4); assert.equal(r.lojas[0].empilhado.pago, 90);
  assert.equal((await A({ acao: 'afiliado_clique', produto: 'creatina', loja: 'mercadolivre' }))[0], 200);
  assert.equal((await A({ acao: 'afiliado_clique', produto: 'creatina', loja: 'evil' }))[0], 400);
  const [, v] = await A({ acao: 'compras_visao' });
  assert.equal(v.cupons.length, 2); assert.equal(v.cupons[1].vencido, true); assert.equal(v.cupons[0].vencido, false);
  assert.equal(v.promos_cartao[0].dias, 4); assert.equal(v.afiliado.produtos[0].cliques, 1); assert.equal(v.cashbacks[0].pct, 4);
  await A({ acao: 'cupom_apagar', id: c1.id });
  assert.equal((await A({ acao: 'compras_visao' }))[1].cupons.length, 1);
  const { COLECOES } = require('../../netlify/functions/prumo-lib/ajuda');
  for (const c of ['cashback_regras', 'cupons', 'promos_cartao', 'afiliado_cliques']) assert.ok(COLECOES.includes(c), c);
});

test('tela Comprar melhor ligada e a lista de compras antiga continua', () => {
  const raiz = path.join(__dirname, '..', '..', 'prumo');
  assert.match(fs.readFileSync(path.join(raiz, 'comprar.js'), 'utf8'), /MB\.telas\.comprar\b/);
  assert.match(fs.readFileSync(path.join(raiz, 'compras.js'), 'utf8'), /lista_listar/);
  assert.match(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), /data-aba="comprar"/);
  assert.match(fs.readFileSync(path.join(raiz, 'mes.js'), 'utf8'), /\['comprar'/);
});
