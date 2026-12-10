'use strict';
// Dono 19-20/11: "mandei o print da fatura, diz que gravou mas os valores não aparecem". A fatura do cartão é uma CONTA
// A PAGAR no dia do vencimento: 'fatura_gravar' guarda o total como lançamento (categoria 'fatura', data = vencimento).
// Ela entra no "A pagar"/"Próximos meses", mas não conta como gasto do mês (as compras já contam) nem baixa o "Tenho".
// Mesmo cartão e mesmo vencimento = mesma fatura: gravar de novo só troca o valor.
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
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const centavos = (n) => Math.round((Number(n) || 0) * 100);
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'cartao';
const MAX_ITENS = 200;
/** Id determinístico do item: mesma fatura + mesma compra = mesmo id (repetir não duplica). Compras idênticas na mesma fatura (dois Pix iguais no mesmo dia) ganham índices 0, 1... pela ordem de aparição. */
const idDoItem = (faturaId, item, ocorrencia) => 'fi-' + crypto.createHash('sha1').update(`${faturaId}|${require('./motor').chave(item)}|${ocorrencia}`).digest('hex').slice(0, 18);

async function agirFaturas(acao, body, c) {
  if (!['fatura_gravar', 'fatura_itemizar', 'fatura_itens', 'fatura_agregadas'].includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  const col = base.collection('lancamentos');
  const arq = base.collection('lancamentos_arquivados');

  if (acao === 'fatura_gravar') {
    const valor = typeof body.valor === 'number' ? body.valor : Number(String(body.valor || '').replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    const venc = String(body.vencimento || '').slice(0, 10);
    if (!(valor > 0)) return [400, { error: 'Digite o total da fatura.' }];
    if (!DATA.test(venc)) return [400, { error: 'Diga a data de vencimento da fatura.' }];
    const nome = String(body.nome || 'Cartão').trim().slice(0, 60) || 'Cartão';
    const id = `fat-${venc}-${slug(nome)}`;
    const hoje = require('./previsto').hojeDe(agoraIso);
    const cartaoId = String(body.cartao_id || '').slice(0, 80) || null;
    if (cartaoId) { // a mesma fatura gravada antes sem cartão (outro nome) é trocada por esta
      for (const x of await listar(col)) if (x.categoria === 'fatura' && x.id !== id && String(x.vencimento || x.data) === venc && (!x.cartao_id || x.cartao_id === cartaoId)) await col.doc(x.id).delete();
    }
    await col.doc(id).set({ data: venc, vencimento: venc, descricao: `Fatura ${nome}`, estabelecimento: nome, valor: r2(valor), tipo: 'despesa', categoria: 'fatura',
      documento: 'fatura_total', cartao_id: cartaoId, status: require('./previsto').statusInicial(venc, hoje), origem: 'fatura', criado_em: agoraIso });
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
  const hoje = require('./previsto').hojeDe(agoraIso);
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

module.exports = { agirFaturas };
