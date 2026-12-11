'use strict';
// Dono 19-20/11: "mandei o print da fatura, diz que gravou mas os valores não aparecem". A fatura do cartão é uma CONTA
// A PAGAR no dia do vencimento: 'fatura_gravar' guarda o total como lançamento (categoria 'fatura', data = vencimento).
// Ela entra no "A pagar"/"Próximos meses", mas não conta como gasto do mês (as compras já contam) nem baixa o "Tenho".
// Mesmo cartão e mesmo vencimento = mesma fatura: gravar de novo só troca o valor.
//
//
// Plano 09/12 (T3.5/T3.7): fatura itemizada. Hoje uma fatura pode existir como UM lançamento agregado
// ("Fatura aberta - Dezembro", despesa, categoria 'outros'): sem detalhe não há gráfico por categoria real nem
// busca por compra. 'fatura_itemizar' quebra esse agregado nas compras, uma por lançamento, com a soma dos itens
// exatamente igual ao total (em centavos; se divergir, nada é gravado e a diferença é mostrada). O agregado vai
// para 'lancamentos_arquivados' (motivo 'fatura_itemizada', desfazível como na Fase 1) e os totais do mês não
// mudam: sai uma despesa agregada, entram itens que somam o mesmo valor. Rodar de novo não duplica nada: o id de
// cada item é um hash do conteúdo + da fatura, então repetir a chamada só reescreve os mesmos documentos.
// A fatura canônica (categoria 'fatura', id fat-...) NÃO é itemizada aqui: ela já é só a conta a pagar e as
// compras dela entram por doc_ler/doc_confirmar; detalhar aqui contaria tudo 2 vezes.
const crypto = require('crypto');
//
// Dono 10/12 (paga no dia 30, no fechamento, mesmo vencendo só em janeiro): a data do PAGAMENTO e a data do
// VENCIMENTO ficam separadas e ligadas. 'fatura_pagar' grava o pagamento (tipo 'pagamento_fatura', fora dos totais)
// com fatura_id + pago_em e marca a fatura com pago_em + pagamento_id, para a tela mostrar "paga em 30/12, vence
// em 10/01". 'fatura_pagamento_vincular' casa pagamentos antigos sem vínculo com a fatura (mesmo valor, data
// próxima do vencimento); sem 'aplicar: true' só sugere, nada grava.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const centavos = (n) => Math.round((Number(n) || 0) * 100);
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const dia = (s) => Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z');
const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'cartao';
const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const ehFatura = (l) => l && l.categoria === 'fatura' && l.tipo === 'despesa';
const ehPagamento = (l) => l && l.tipo === 'pagamento_fatura';

/** Id determinístico do pagamento de uma fatura numa data: pagar de novo no mesmo dia atualiza, não duplica. */
function idPagamento(faturaId, pagoEm) {
  return `pag-${String(faturaId || '').replace(/^fat-/, '')}-${pagoEm}`.slice(0, 80);
}

/** Acha a fatura: pelo id direto ou pelo vencimento (+ nome/valor quando há mais de uma no mesmo dia). */
function acharFatura(lancs, { fatura_id, vencimento, nome, valor }) {
  const lista = (lancs || []).filter(ehFatura);
  if (fatura_id) {
    const porId = lista.find((x) => x.id === fatura_id);
    if (porId) return porId;
    return null;
  }
  if (!vencimento || !DATA.test(vencimento)) return null;
  let cands = lista.filter((x) => String(x.vencimento || x.data).slice(0, 10) === vencimento);
  if (nome) { const n = slug(nome); const comNome = cands.filter((x) => slug(x.estabelecimento || x.descricao).includes(n) || n.includes(slug(x.estabelecimento || x.descricao))); if (comNome.length) cands = comNome; }
  if (valor > 0) { const comValor = cands.filter((x) => centavos(x.valor) === centavos(valor)); if (comValor.length) cands = comValor; }
  return cands.length === 1 ? cands[0] : null;
}

/**
 * Casa pagamentos de fatura sem vínculo com a fatura aberta: mesmo valor e pagamento até 60 dias antes do
 * vencimento (o dono paga no dia 30 do mês anterior) ou até 7 dias depois (atraso). Um para um, pelo mais próximo.
 * Puro: só sugere, nada grava.
 */
function sugerirVinculos(lancs) {
  const pagamentos = (lancs || []).filter((l) => ehPagamento(l) && !l.fatura_id && DATA.test(String(l.data)));
  const faturas = (lancs || []).filter(ehFatura);
  const usados = new Set();
  const vinculos = [];
  for (const p of pagamentos) {
    const cands = faturas
      .filter((f) => !usados.has(f.id) && centavos(f.valor) === centavos(p.valor))
      .map((f) => ({ f, diff: Math.round((dia(f.vencimento || f.data) - dia(p.data)) / 86400000) }))
      .filter(({ diff }) => diff >= -7 && diff <= 60)
      .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff));
    if (!cands.length) continue;
    const { f, diff } = cands[0];
    usados.add(f.id);
    vinculos.push({ pagamento_id: p.id, fatura_id: f.id, pago_em: String(p.data).slice(0, 10), vencimento: String(f.vencimento || f.data).slice(0, 10), valor: r2(p.valor), dias_antes: diff });
  }
  return vinculos;
}

const MAX_ITENS = 200;
/** Id determinístico do item: mesma fatura + mesma compra = mesmo id (repetir não duplica). Compras idênticas na mesma fatura (dois Pix iguais no mesmo dia) ganham índices 0, 1... pela ordem de aparição. */
const idDoItem = (faturaId, item, ocorrencia) => 'fi-' + crypto.createHash('sha1').update(`${faturaId}|${require('./motor').chave(item)}|${ocorrencia}`).digest('hex').slice(0, 18);


async function agirFaturas(acao, body, c) {
  if (!['fatura_gravar', 'fatura_itemizar', 'fatura_itens', 'fatura_agregadas', 'fatura_pagar', 'fatura_despagar', 'fatura_pagamento_vincular'].includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  const col = base.collection('lancamentos');
  const arq = base.collection('lancamentos_arquivados');
  const hoje = require('./previsto').hojeDe(agoraIso);
  const statusInicial = require('./previsto').statusInicial;

  if (acao === 'fatura_pagamento_vincular') {
    const todos = await listar(col);
    const vinculos = sugerirVinculos(todos);
    if (body.aplicar !== true) return [200, { vinculos, aplicados: 0, grava: false }];
    let aplicados = 0; const ignorados = [];
    for (const v of vinculos) {
      const pagSnap = await col.doc(v.pagamento_id).get();
      const fatSnap = await col.doc(v.fatura_id).get();
      if (!pagSnap || !pagSnap.exists || !fatSnap || !fatSnap.exists) continue;
      const fat = fatSnap.data() || {};
      if (fat.pago_em && fat.pagamento_id && fat.pagamento_id !== v.pagamento_id) { ignorados.push({ ...v, motivo: 'fatura já paga por outro pagamento' }); continue; }
      const pag = pagSnap.data() || {};
      await col.doc(v.pagamento_id).set({ ...pag, fatura_id: v.fatura_id, pago_em: v.pago_em, vencimento: v.vencimento });
      if (!fat.pago_em) await col.doc(v.fatura_id).set({ ...fat, pago_em: v.pago_em, pagamento_id: v.pagamento_id });
      aplicados++;
    }
    return [200, { vinculos, aplicados, ignorados, grava: true }];
  }

  if (acao === 'fatura_pagar') {
    const faturaId = texto(body.fatura_id, 80) || null;
    const vencimento = texto(body.vencimento, 10) || null;
    const pagoEm = texto(body.pago_em, 10) || hoje;
    if (!DATA.test(pagoEm)) return [400, { error: 'Diga a data do pagamento (AAAA-MM-DD).' }];
    const todos = await listar(col);
    const fatura = acharFatura(todos, { fatura_id: faturaId, vencimento, nome: texto(body.nome, 60), valor: Number(body.valor) });
    if (!fatura) return [404, { error: 'Não achei essa fatura. Confira o vencimento ou o cartão.' }];
    const valor = Number(body.valor) > 0 ? r2(body.valor) : r2(fatura.valor);
    if (!(valor > 0)) return [400, { error: 'Digite o valor pago.' }];
    const quitada = centavos(valor) >= centavos(fatura.valor);
    const nome = String(fatura.estabelecimento || fatura.descricao || 'Cartão').replace(/^Fatura\s+/i, '').trim() || 'Cartão';
    // Um pagamento por fatura: pagar de novo move o pagamento (mesma data não duplica; outra data atualiza a data).
    const pagId = (fatura.pagamento_id && String(fatura.pagamento_id)) || idPagamento(fatura.id, pagoEm);
    const pagSnap = await col.doc(pagId).get();
    const antigo = (pagSnap && pagSnap.exists && pagSnap.data()) || {};
    await col.doc(pagId).set({ ...antigo, data: pagoEm, data_processamento: null, descricao: `Pagamento fatura ${nome}`, estabelecimento: nome,
      valor, tipo: 'pagamento_fatura', categoria: 'financeiro', documento: 'pagamento_fatura',
      vencimento: String(fatura.vencimento || fatura.data).slice(0, 10), fatura_id: fatura.id, pago_em: pagoEm,
      cartao_id: fatura.cartao_id || null, status: statusInicial(pagoEm, hoje), origem: 'fatura_pagar', criado_em: antigo.criado_em || agoraIso, atualizado_em: agoraIso });
    if (quitada) await col.doc(fatura.id).set({ ...fatura, pago_em: pagoEm, pagamento_id: pagId });
    return [200, { ok: true, id: pagId, fatura_id: fatura.id, pago_em: pagoEm, vencimento: String(fatura.vencimento || fatura.data).slice(0, 10), valor, quitada }];
  }

  // F03 (10/12/2026): desfazer o "Pagar fatura" (regra do dono: tudo pode ser desfeito). Apaga o pagamento ligado
  // e tira pago_em/pagamento_id da fatura; a fatura volta para o "a pagar".
  if (acao === 'fatura_despagar') {
    const faturaId = texto(body.fatura_id, 80);
    if (!faturaId) return [400, { error: 'Diga qual fatura.' }];
    const snap = await col.doc(faturaId).get();
    const fatura = snap && snap.exists ? { id: faturaId, ...snap.data() } : null;
    if (!ehFatura(fatura)) return [404, { error: 'Não achei essa fatura.' }];
    if (fatura.pagamento_id) await col.doc(String(fatura.pagamento_id)).delete();
    const { pago_em, pagamento_id, ...resto } = fatura; // eslint-disable-line no-unused-vars
    await col.doc(faturaId).set(resto);
    return [200, { ok: true, fatura_id: faturaId }];
  }

  // fatura_gravar: regrava o total no vencimento (só quando a ação é esta — as ações de
  // detalhar/pagar caem fora daqui e seguem abaixo).
  if (acao === 'fatura_gravar') {
    const valor = typeof body.valor === 'number' ? body.valor : Number(String(body.valor || '').replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    const venc = String(body.vencimento || '').slice(0, 10);
    if (!(valor > 0)) return [400, { error: 'Digite o total da fatura.' }];
    if (!DATA.test(venc)) return [400, { error: 'Diga a data de vencimento da fatura.' }];
    const nome = String(body.nome || 'Cartão').trim().slice(0, 60) || 'Cartão';
    const id = `fat-${venc}-${slug(nome)}`;
    const cartaoId = String(body.cartao_id || '').slice(0, 80) || null;
    if (cartaoId) { // a mesma fatura gravada antes sem cartão (outro nome) é trocada por esta
      for (const x of await listar(col)) if (x.categoria === 'fatura' && x.id !== id && String(x.vencimento || x.data) === venc && (!x.cartao_id || x.cartao_id === cartaoId)) await col.doc(x.id).delete();
    }
    const anterior = await col.doc(id).get();
    const jaPaga = (anterior && anterior.exists && anterior.data()) || {};
    // Regravar troca o valor, mas nunca apaga o pagamento já ligado (pago_em/pagamento_id).
    const mantem = {};
    if (jaPaga.pago_em) mantem.pago_em = jaPaga.pago_em;
    if (jaPaga.pagamento_id) mantem.pagamento_id = jaPaga.pagamento_id;
    await col.doc(id).set({ data: venc, vencimento: venc, descricao: `Fatura ${nome}`, estabelecimento: nome, valor: r2(valor), tipo: 'despesa', categoria: 'fatura',
      documento: 'fatura_total', cartao_id: cartaoId, status: statusInicial(venc, hoje), origem: 'fatura', criado_em: jaPaga.criado_em || agoraIso, ...mantem });
    return [200, { ok: true, id }];
  }

  // A fatura agregada: um lançamento despesa que É o total ("Fatura aberta - Dezembro"). Vive em 'lancamentos'
  // enquanto não detalhada; depois de detalhada, em 'lancamentos_arquivados' (motivo 'fatura_itemizada').
  const faturaId = String((body && body.id) || '').slice(0, 80);
  async function acharAgregada() {
    if (!faturaId) return { erro: [400, { error: 'Diga qual fatura detalhar.' }] };
    const s = await col.doc(faturaId).get();
    if (s && s.exists) return { fatura: { id: faturaId, ...s.data() }, arquivada: false };
    const a = await arq.doc(faturaId).get();
    if (a && a.exists && a.data().motivo === 'fatura_itemizada') { const { arquivado_em, motivo, item_ids, ...orig } = a.data(); return { fatura: { id: faturaId, ...orig }, arquivada: true }; }
    return { erro: [404, { error: 'Essa fatura não existe ou já foi detalhada de outro jeito.' }] };
  }
  const itensDaFatura = async () => (await listar(col)).filter((x) => x.fatura_id === faturaId);

  if (acao === 'fatura_itens') {
    const ach = await acharAgregada(); if (ach.erro) return ach.erro;
    const itens = (await itensDaFatura()).sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const soma = r2(itens.reduce((t, x) => t + (Number(x.valor) || 0), 0));
    return [200, { id: faturaId, descricao: ach.fatura.descricao, total: r2(ach.fatura.valor), soma_itens: soma, diferenca: r2(ach.fatura.valor - soma), itens }];
  }

  if (acao === 'fatura_agregadas') {
    // Candidatas a detalhar: total de fatura que entrou como lançamento comum, sem par canônico (a cópia repetida
    // da Fase 1 se resolve por 'fatura_duplicada_remover', não aqui) e sem itens ligados ainda.
    const todos = await listar(col);
    const pares = require('./duplicidade').detectarFaturasDuplicadas(todos);
    const duplicados = new Set(pares.map((p) => p.duplicado.id));
    const comItens = new Set(todos.filter((x) => x.fatura_id).map((x) => x.fatura_id));
    const ehPagamento = (l) => l.tipo === 'pagamento_fatura' || /pagamento\s+de\s+fatura|fatura\s+paga/i.test(String(l.descricao || ''));
    const candidatas = todos.filter((l) => l && !ehPagamento(l) && l.tipo === 'despesa' && l.categoria !== 'fatura' && /fatura/i.test(String(l.descricao || '')) && !duplicados.has(l.id) && !comItens.has(l.id))
      .map((l) => ({ id: l.id, data: String(l.data).slice(0, 10), descricao: l.descricao || '', valor: r2(l.valor), categoria: l.categoria || 'outros' }));
    return [200, { itens: candidatas }];
  }

  // 'fatura_itemizar': { id, itens: [{ data, descricao, estabelecimento, valor, categoria, ... }] }
  const ach = await acharAgregada(); if (ach.erro) return ach.erro;
  const fatura = ach.fatura;
  if (fatura.categoria === 'fatura') return [409, { error: 'Essa fatura já é só a conta a pagar no vencimento. As compras dela entram ao ler a fatura (foto/print) ou por "doc_confirmar" — detalhar aqui contaria tudo 2 vezes.' }];
  if (fatura.tipo !== 'despesa') return [400, { error: 'Só uma despesa agregada pode ser detalhada em compras.' }];
  const brutos = Array.isArray(body.itens) ? body.itens.slice(0, MAX_ITENS) : [];
  if (!brutos.length) return [400, { error: 'Diga as compras da fatura (pelo menos uma).' }];
  const { normalizarLancamento } = require('./documentos');
  const normalizados = [];
  for (const b of brutos) {
    const v = normalizarLancamento(b, null);
    if (!v.ok) return [400, { error: `Compra inválida (${v.motivo}): ${String((b && (b.descricao || b.estabelecimento)) || '').slice(0, 60)}.` }];
    if (v.item.tipo !== 'despesa') return [400, { error: 'Compra de fatura é despesa: só entram gastos.' }];
    normalizados.push(v.item);
  }
  const totalCent = centavos(fatura.valor);
  const somaCent = normalizados.reduce((t, x) => t + centavos(x.valor), 0);
  if (somaCent !== totalCent) return [422, { error: `A soma das compras (${r2(somaCent / 100)}) não bate com o total da fatura (${r2(totalCent / 100)}). Nada foi gravado.`, soma_itens: r2(somaCent / 100), total_fatura: r2(totalCent / 100), diferenca: r2((totalCent - somaCent) / 100) }];
  const vencimento = String(fatura.vencimento || fatura.data).slice(0, 10);
  const vistos = new Map();
  const prontos = normalizados.map((item) => {
    const k = require('./motor').chave(item); const oc = vistos.get(k) || 0; vistos.set(k, oc + 1);
    return { id: idDoItem(faturaId, item, oc), ...item, fatura_id: faturaId, vencimento, documento: 'fatura_item', origem: 'fatura_item',
      cartao_id: fatura.cartao_id || item.cartao_id || null, status: require('./previsto').statusInicial(item.data, hoje), criado_em: agoraIso };
  });
  // Re-detalhar com outra lista: itens antigos desta fatura que saíram da lista somem (só os desta fatura).
  const antigos = await itensDaFatura();
  const novosIds = new Set(prontos.map((x) => x.id));
  for (const x of antigos) if (!novosIds.has(x.id)) await col.doc(x.id).delete();
  const jaExistiamAntes = new Set(antigos.map((x) => x.id));
  let jaExistiam = 0;
  for (const { id, ...dados } of prontos) { if (jaExistiamAntes.has(id)) jaExistiam++; await col.doc(id).set(dados); }
  let arquivado = false;
  if (!ach.arquivada) {
    await arq.doc(faturaId).set({ ...fatura, arquivado_em: agoraIso, motivo: 'fatura_itemizada', item_ids: prontos.map((x) => x.id) });
    await col.doc(faturaId).delete();
    arquivado = true;
  } else {
    await arq.doc(faturaId).set({ ...fatura, arquivado_em: agoraIso, motivo: 'fatura_itemizada', item_ids: prontos.map((x) => x.id) });
  }
  return [200, { ok: true, id: faturaId, total: r2(totalCent / 100), soma_itens: r2(somaCent / 100), itens: prontos.length, ja_existiam: jaExistiam, arquivado, item_ids: prontos.map((x) => x.id) }];
}

module.exports = { agirFaturas, sugerirVinculos, acharFatura, idPagamento };
