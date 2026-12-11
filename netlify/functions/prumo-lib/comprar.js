'use strict';
// Comprar melhor (3ª leva do compilado de 10/12/2026). Nada compra sozinho.
// F41 comparar antes de comprar: busca em 3 lojas com link de afiliado + ofertas reais do robô de afiliados.
// F51 afiliado dentro do Finance: mesma conta do Body Coach (Mercado Livre e Amazon); cliques contados por produto.
// F42 item que você costuma comprar entrou em oferta · F40 cashback que você deixou de ganhar · F43 cupons (sem vencidos)
// F72 empilhar cupom + cashback + pontos do cartão · F46 promoções do cartão para usar antes de vencer.
// A API de busca do Mercado Livre exige token (403 sem login), então o preço das lojas é conferido no próprio link.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const texto = (s, n = 80) => String(s == null ? '' : s).trim().slice(0, n);
const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/[R$%\s]/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const dataOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : null;

// Mesma conta de afiliados do Body Coach (apps/body-coach/src/lib/ferramentas/loja.ts). São códigos públicos de link.
const AFILIADOS = { amazon: 'gilcambe-20', mercadolivre: '96374820', mercadolivreNome: 'gildivanbezerra' };
const URL_OFERTAS = 'https://achados-nexia.pages.dev/ofertas.json';
const LOJAS = ['mercadolivre', 'amazon', 'shopee'];

function linksDe(produto) {
  const q = texto(produto, 100);
  const ml = `https://lista.mercadolivre.com.br/${encodeURIComponent(q.replace(/\s+/g, '-'))}?matt_word=${encodeURIComponent(AFILIADOS.mercadolivreNome)}&matt_tool=${encodeURIComponent(AFILIADOS.mercadolivre)}`;
  const amz = `https://www.amazon.com.br/s?k=${encodeURIComponent(q)}&tag=${encodeURIComponent(AFILIADOS.amazon)}`;
  const sh = `https://shopee.com.br/search?keyword=${encodeURIComponent(q)}`;
  return [{ loja: 'mercadolivre', nome: 'Mercado Livre', url: ml, afiliado: true }, { loja: 'amazon', nome: 'Amazon', url: amz, afiliado: true }, { loja: 'shopee', nome: 'Shopee', url: sh, afiliado: false }];
}

/** Ofertas do robô parecidas com o produto (todas as palavras de 3+ letras precisam aparecer no título). */
function ofertasParecidas(ofertas, produto, max = 6) {
  const pal = sem(produto).split(' ').filter((p) => p.length >= 3);
  if (!pal.length) return [];
  return (ofertas || []).filter((o) => { const t = sem(o.titulo); return pal.every((p) => t.includes(p)); })
    .sort((a, b) => (Number(a.preco) || 1e9) - (Number(b.preco) || 1e9)).slice(0, max)
    .map((o) => ({ titulo: String(o.titulo).slice(0, 160), loja: o.loja, preco: num(o.preco), preco_antigo: num(o.preco_antigo), desconto: num(o.desconto), link: /^https:\/\//.test(String(o.link)) ? o.link : null }));
}

const lojaDe = (s) => sem(s).replace(/ /g, '');
const casaLoja = (a, b) => { const x = lojaDe(a), y = lojaDe(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };
const valido = (item, hoje) => !item.validade || item.validade >= hoje;

/** F72: para um preço, a melhor combinação de cupom + cashback + pontos do melhor cartão. */
function empilhar({ preco, loja, cupons = [], cashbacks = [], cartoes = [] }, hoje) {
  const p = num(preco); if (!(p > 0)) return null;
  const cs = cupons.filter((c) => valido(c, hoje) && casaLoja(c.loja, loja) && !(num(c.minimo) > p));
  const valorCupom = (c) => c.tipo === 'reais' ? Math.min(num(c.desconto) || 0, p) : p * (num(c.desconto) || 0) / 100;
  const cupom = cs.sort((a, b) => valorCupom(b) - valorCupom(a))[0] || null;
  const desc = cupom ? r2(valorCupom(cupom)) : 0;
  const pago = r2(p - desc);
  const cb = cashbacks.filter((c) => valido(c, hoje) && casaLoja(c.loja, loja)).sort((a, b) => (num(b.pct) || 0) - (num(a.pct) || 0))[0] || null;
  const vCb = cb ? r2(pago * (num(cb.pct) || 0) / 100) : 0;
  const k = cartoes.map((x) => ({ nome: x.nome, v: pago * (Number(x.pontos_por_real) || 0) / 1000 * (Number(x.valor_milheiro) || 0) })).sort((a, b) => b.v - a.v)[0];
  const vPts = k && k.v > 0 ? r2(k.v) : 0;
  return { preco: r2(p), cupom: cupom ? { codigo: cupom.codigo, desconto: desc } : null, pago, cashback: cb ? { app: cb.app, pct: num(cb.pct), valor: vCb } : null,
    cartao: vPts ? { nome: k.nome, valor_pontos: vPts } : null, ganho_total: r2(desc + vCb + vPts), custo_final: r2(pago - vCb - vPts) };
}

/** F40: compras dos últimos 60 dias em lojas com cashback cadastrado (o quanto teria voltado). */
function cashbackPerdido(lancs, cashbacks, hoje) {
  const ini = new Date(Date.parse(hoje + 'T12:00:00Z') - 60 * 86400000).toISOString().slice(0, 10);
  const out = [];
  for (const l of lancs || []) {
    if (l.tipo !== 'despesa' || l.categoria === 'fatura' || String(l.data) < ini || String(l.data) > hoje || l.cashback_usado) continue;
    const cb = (cashbacks || []).filter((c) => casaLoja(c.loja, l.estabelecimento || l.descricao)).sort((a, b) => (num(b.pct) || 0) - (num(a.pct) || 0))[0];
    if (cb) out.push({ id: l.id || null, descricao: l.estabelecimento || l.descricao, data: l.data, valor: Number(l.valor), app: cb.app, pct: num(cb.pct), perdido: r2(Number(l.valor) * (num(cb.pct) || 0) / 100) });
  }
  return { itens: out.sort((a, b) => b.perdido - a.perdido).slice(0, 20), total: r2(out.reduce((t, x) => t + x.perdido, 0)) };
}

/** F42: o que você compra de novo (2+ vezes em 6 meses) e está no feed de ofertas. */
function habituaisEmOferta(lancs, ofertas, hoje) {
  const ini = new Date(Date.parse(hoje + 'T12:00:00Z') - 183 * 86400000).toISOString().slice(0, 10);
  const conta = new Map();
  for (const l of lancs || []) {
    if (l.tipo !== 'despesa' || String(l.data) < ini) continue;
    for (const it of Array.isArray(l.itens) ? l.itens : [l.descricao]) { const k = sem(typeof it === 'string' ? it : it && (it.nome || it.descricao)).split(' ').filter((p) => p.length >= 4).slice(0, 2).join(' '); if (k) conta.set(k, (conta.get(k) || 0) + 1); }
  }
  const out = [];
  for (const [termo, vezes] of conta) { if (vezes < 2) continue; const of = ofertasParecidas(ofertas, termo, 2); if (of.length) out.push({ termo, vezes, ofertas: of }); }
  return out.slice(0, 10);
}

/** F46: promoções do cartão que vencem logo. */
const promosVencendo = (promos, hoje) => (promos || []).filter((p) => p.ate && p.ate >= hoje).map((p) => ({ ...p, dias: Math.round((Date.parse(p.ate) - Date.parse(hoje)) / 86400000) })).sort((a, b) => a.dias - b.dias);

let cacheOfertas = null;
async function lerOfertas(f, agoraMs) {
  if (cacheOfertas && agoraMs - cacheOfertas.em < 3600000) return cacheOfertas.lista;
  try { const r = await f(URL_OFERTAS); const j = r && r.ok ? await r.json() : null; const lista = Array.isArray(j && j.ofertas) ? j.ofertas.slice(0, 500) : []; cacheOfertas = { em: agoraMs, lista }; return lista; } catch { return []; }
}

const COLS = { cashback: 'cashback_regras', cupom: 'cupons', promo_cartao: 'promos_cartao' };
function validar(tipo, b) {
  if (tipo === 'cashback') { const loja = texto(b.loja, 60), app = texto(b.app, 40) || 'Cashback', pct = num(b.pct); if (!loja || !(pct > 0 && pct <= 50)) return { erro: 'Informe a loja e o % de cashback (até 50%).' }; return { item: { loja, app, pct, validade: dataOk(b.validade) } }; }
  if (tipo === 'cupom') { const loja = texto(b.loja, 60), codigo = texto(b.codigo, 40).toUpperCase(), desconto = num(b.desconto), t = b.tipo === 'reais' ? 'reais' : 'pct'; if (!loja || !codigo || !(desconto > 0) || (t === 'pct' && desconto > 90)) return { erro: 'Informe loja, código e desconto.' }; return { item: { loja, codigo, desconto, tipo: t, minimo: num(b.minimo) || null, validade: dataOk(b.validade), testado: !!b.testado } }; }
  const cartao = texto(b.cartao, 40), descricao = texto(b.descricao, 140); if (!cartao || !descricao) return { erro: 'Informe o cartão e a promoção.' };
  return { item: { cartao, descricao, ate: dataOk(b.ate) } };
}

const ACOES = ['comparar_produto', 'afiliado_clique', 'compras_visao', 'cashback_salvar', 'cashback_apagar', 'cupom_salvar', 'cupom_apagar', 'promo_cartao_salvar', 'promo_cartao_apagar', 'cashback_marcar_usado'];
async function agirCompras(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const hoje = new Date(Date.parse(c.agoraIso) - 3 * 3600000).toISOString().slice(0, 10);
  const f = (c.deps && c.deps.fetch) || ((...a) => fetch(...a));
  const b = body || {};
  const m = /^(cashback|cupom|promo_cartao)_(salvar|apagar)$/.exec(acao);
  if (m) {
    const col = c.base.collection(COLS[m[1]]);
    if (m[2] === 'apagar') { const id = texto(b.id, 80); if (!id) return [400, { error: 'Diga qual apagar.' }]; await col.doc(id).delete(); return [200, { ok: true }]; }
    const v = validar(m[1], b); if (v.erro) return [400, { error: v.erro }];
    const id = texto(b.id, 80) || `${m[1]}_${Date.parse(c.agoraIso)}_${Math.random().toString(36).slice(2, 6)}`;
    await col.doc(id).set({ ...v.item, id, atualizado_em: c.agoraIso }); return [200, { ok: true, id }];
  }
  if (acao === 'cashback_marcar_usado') { // a compra teve cashback: some da lista de "perdido"
    const id = texto(b.id, 80); const col = c.base.collection('lancamentos'); const s = await col.doc(id).get();
    if (!s || !s.exists) return [404, { error: 'Lançamento não encontrado.' }];
    await col.doc(id).set({ ...s.data(), cashback_usado: !b.desfazer }); return [200, { ok: true }];
  }
  if (acao === 'afiliado_clique') {
    const produto = texto(b.produto, 100), loja = LOJAS.includes(b.loja) ? b.loja : null;
    if (!produto || !loja) return [400, { error: 'Produto e loja.' }];
    await c.base.collection('afiliado_cliques').doc(`${Date.parse(c.agoraIso)}_${Math.random().toString(36).slice(2, 6)}`).set({ produto, loja, em: c.agoraIso });
    return [200, { ok: true }];
  }
  const [cashbacks, cupons, promos, cartoes] = await Promise.all([c.listar(c.base.collection(COLS.cashback)), c.listar(c.base.collection(COLS.cupom)), c.listar(c.base.collection(COLS.promo_cartao)), c.listar(c.base.collection('cartoes'))]);
  if (acao === 'comparar_produto') {
    const produto = texto(b.produto, 100); if (sem(produto).length < 3) return [400, { error: 'Escreva o produto (ex.: creatina 300g).' }];
    const ofertas = ofertasParecidas(await lerOfertas(f, Date.parse(c.agoraIso)), produto);
    const lojas = linksDe(produto).map((l) => ({ ...l, cupons: cupons.filter((x) => valido(x, hoje) && casaLoja(x.loja, l.nome)).map((x) => ({ codigo: x.codigo, desconto: x.desconto, tipo: x.tipo, testado: x.testado })),
      cashback: (cashbacks.filter((x) => valido(x, hoje) && casaLoja(x.loja, l.nome)).sort((a, z) => z.pct - a.pct)[0]) || null,
      empilhado: num(b.preco) > 0 ? empilhar({ preco: b.preco, loja: l.nome, cupons, cashbacks, cartoes }, hoje) : null }));
    return [200, { produto, lojas, ofertas, aviso: 'Confira o preço final no site (frete e vendedor mudam o valor). Links do Mercado Livre e da Amazon são de afiliado: a compra sai pelo mesmo preço para você.' }];
  }
  // compras_visao
  const lancs = await c.listar(c.base.collection('lancamentos'));
  const ofertas = await lerOfertas(f, Date.parse(c.agoraIso));
  const cliques = await c.listar(c.base.collection('afiliado_cliques'));
  const porProduto = {}; for (const x of cliques) { const k = x.produto; porProduto[k] = porProduto[k] || { produto: k, cliques: 0, lojas: {} }; porProduto[k].cliques++; porProduto[k].lojas[x.loja] = (porProduto[k].lojas[x.loja] || 0) + 1; }
  return [200, { cashbacks, cupons: cupons.map((x) => ({ ...x, vencido: !valido(x, hoje) })).sort((a, z) => Number(a.vencido) - Number(z.vencido)), promos_cartao: promosVencendo(promos, hoje),
    cashback_perdido: cashbackPerdido(lancs, cashbacks, hoje), habituais_em_oferta: habituaisEmOferta(lancs, ofertas, hoje),
    afiliado: { produtos: Object.values(porProduto).sort((a, z) => z.cliques - a.cliques).slice(0, 20), aviso: 'Aqui contamos os cliques. A comissão de verdade aparece no painel de afiliados do Mercado Livre e da Amazon.' } }];
}

module.exports = { agirCompras, linksDe, ofertasParecidas, empilhar, cashbackPerdido, habituaisEmOferta, promosVencendo, AFILIADOS, _limpar: () => { cacheOfertas = null; } };
