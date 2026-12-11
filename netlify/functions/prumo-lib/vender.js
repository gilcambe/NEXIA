'use strict';
// Vender o que não usa (3ª leva do compilado de 10/12/2026). O app prepara; quem anuncia e fecha é a pessoa.
// F50 itens parados: compras antigas de valor que podem virar dinheiro, com preço ESTIMADO pela idade.
// F78 foto vira anúncio: a IA grátis de imagem descreve o item (título e descrição); o preço vem da conta, não da IA.
// F79 negociador: lê a mensagem do comprador e sugere resposta e contraproposta dentro do mínimo. Nunca envia nem fecha.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const texto = (s, n = 80) => String(s == null ? '' : s).trim().slice(0, n);
const num = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const meses = (de, ate) => { const [a, m] = String(de).split('-').map(Number); const [b, n] = String(ate).split('-').map(Number); return (b - a) * 12 + (n - m); };
const ESTADOS = { novo: 0.9, otimo: 0.8, bom: 0.65, usado: 0.5, defeito: 0.25 };
// Serviço, comida, conta e transporte não viram item para vender.
const NAO_E_ITEM = /assinatura|netflix|spotify|ifood|rappi|uber|99|mercado|supermerc|atacad|farmac|drogar|posto|combust|restaur|lanch|padar|aluguel|condom|energia|luz|agua|internet|telefon|celular plano|seguro|iptu|ipva|escola|faculd|curso|mensalidade|academia|hotel|passagem|viagem|pedagio|estacion|tarifa|juros|anuidade|pix|transfer|boleto|fatura/;

/** Preço estimado de revenda: % do valor pago pela idade (meses) e pelo estado. Estimativa, não avaliação. */
function precoEstimado(valorPago, idadeMeses, estado = 'bom') {
  const v = num(valorPago); if (!(v > 0)) return null;
  const idade = Math.max(0, Number(idadeMeses) || 0);
  const base = idade < 6 ? 0.8 : idade < 12 ? 0.7 : idade < 24 ? 0.55 : idade < 36 ? 0.45 : idade < 60 ? 0.35 : 0.25;
  const fator = (ESTADOS[estado] || ESTADOS.bom) / ESTADOS.bom;
  const sugerido = Math.max(10, Math.round(v * Math.min(0.95, base * fator) / 5) * 5);
  return { sugerido, minimo: Math.max(10, Math.round(sugerido * 0.8 / 5) * 5), pct_do_pago: Math.round((sugerido / v) * 100) };
}

/** F50: despesas de 6 meses a 5 anos atrás, de R$ 150+, que parecem objeto (não serviço). */
function itensParados(lancs, hoje, jaListados = []) {
  const ja = new Set(jaListados.map((x) => x.origem_id).filter(Boolean));
  const mesHoje = hoje.slice(0, 7);
  return (lancs || []).filter((l) => l.tipo === 'despesa' && Number(l.valor) >= 150 && l.categoria !== 'fatura' && !['moradia', 'alimentacao', 'saude', 'educacao', 'impostos', 'financeiro', 'assinaturas', 'transporte', 'investimentos'].includes(l.categoria)
    && !NAO_E_ITEM.test(sem(l.descricao || l.estabelecimento)) && !ja.has(l.id))
    .map((l) => ({ l, idade: meses(String(l.data).slice(0, 7), mesHoje) })).filter((x) => x.idade >= 6 && x.idade <= 60)
    .map(({ l, idade }) => ({ origem_id: l.id || null, nome: texto(l.descricao || l.estabelecimento, 80), comprado_em: l.data, valor_pago: r2(l.valor), idade_meses: idade, preco: precoEstimado(l.valor, idade) }))
    .sort((a, b) => b.valor_pago - a.valor_pago).slice(0, 15);
}

function linksPesquisa(nome) {
  const q = texto(nome, 80);
  return [{ nome: 'Mercado Livre', url: `https://lista.mercadolivre.com.br/${encodeURIComponent(q.replace(/\s+/g, '-'))}` }, { nome: 'OLX', url: `https://www.olx.com.br/brasil?q=${encodeURIComponent(q)}` }];
}

/** Texto pronto para colar no anúncio. */
function montarAnuncio(it) {
  const titulo = texto(it.titulo || it.nome, 60);
  const est = { novo: 'Novo, sem uso', otimo: 'Ótimo estado', bom: 'Bom estado', usado: 'Usado, com marcas de uso', defeito: 'Com defeito (detalhes abaixo)' }[it.estado] || 'Bom estado';
  const linhas = [titulo, '', `Estado: ${est}.`];
  if (it.descricao) linhas.push(texto(it.descricao, 600));
  if (it.comprado_em) linhas.push(`Comprado em ${String(it.comprado_em).slice(5, 7)}/${String(it.comprado_em).slice(0, 4)}.`);
  if (it.faq && it.faq.entrega) linhas.push(`Entrega: ${texto(it.faq.entrega, 120)}`);
  if (it.faq && it.faq.troca) linhas.push(`Troca: ${texto(it.faq.troca, 120)}`);
  if (it.preco_anuncio) linhas.push('', `Valor: R$ ${Number(it.preco_anuncio).toFixed(2).replace('.', ',')}`);
  return { titulo, texto: linhas.join('\n') };
}

/** F79: classifica a mensagem do comprador e sugere a resposta. Quem decide e envia é a pessoa. */
function negociar(it, mensagem) {
  const m = sem(mensagem);
  const anuncio = num(it.preco_anuncio) || (it.preco && it.preco.sugerido) || null;
  const minimo = num(it.preco_minimo) || (it.preco && it.preco.minimo) || null;
  const valores = [...m.matchAll(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/g)].map((x) => Number(x[1].replace(/\./g, '') + (x[2] ? '.' + x[2] : ''))).filter((v) => v >= 5 && (!anuncio || v <= anuncio * 1.5));
  const proposta = /(faz|fazer|aceita|aceitaria|consegue|deixa|fecha|fechar|pago|dou|ofereco|por)\b/.test(m) && valores.length ? valores[valores.length - 1] : null;
  if (proposta != null && minimo) {
    if (proposta >= minimo) return { tipo: 'proposta', valor_proposto: proposta, acao: 'aceitar', sugestao: `Combinado em R$ ${proposta.toFixed(2).replace('.', ',')}. Como prefere fazer a entrega/retirada?`, nota: 'A proposta está dentro do mínimo que você definiu. Aceitar é com você.' };
    const contra = Math.max(minimo, Math.round(((proposta + (anuncio || minimo)) / 2) / 5) * 5);
    return { tipo: 'proposta', valor_proposto: proposta, acao: 'contraproposta', contraproposta: contra, sugestao: `Obrigado pelo interesse! Por R$ ${proposta.toFixed(2).replace('.', ',')} não consigo, mas faço por R$ ${contra.toFixed(2).replace('.', ',')}.`, nota: `Abaixo do seu mínimo (R$ ${minimo.toFixed(2).replace('.', ',')}).` };
  }
  const faq = it.faq || {};
  const resp = (s) => ({ tipo: 'pergunta', acao: 'responder', sugestao: s });
  if (/disponivel|ainda tem|tem ainda|vendido|esta a venda/.test(m)) return resp(it.status === 'vendido' ? 'Que pena, já foi vendido.' : 'Sim, ainda está disponível!');
  if (/entrega|envia|frete|retir|correio|busca/.test(m)) return resp(faq.entrega ? texto(faq.entrega, 200) : 'Posso combinar a retirada ou envio. Qual é o seu bairro/CEP?');
  if (/troca/.test(m)) return resp(faq.troca ? texto(faq.troca, 200) : 'No momento prefiro vender, não troco.');
  if (/garantia|nota fiscal|nf\b/.test(m)) return resp(faq.garantia ? texto(faq.garantia, 200) : 'É usado, sem garantia de loja. Pode ver funcionando antes de levar.');
  if (/estado|defeito|risco|arranh|funciona/.test(m)) return resp(it.descricao ? `Está ${({ novo: 'novo', otimo: 'em ótimo estado', bom: 'em bom estado', usado: 'usado, com marcas de uso', defeito: 'com defeito' })[it.estado] || 'em bom estado'}. ${texto(it.descricao, 160)}` : 'Está em bom estado e funcionando. Posso mandar mais fotos.');
  if (/motivo|por que (esta )?vend/.test(m)) return resp(faq.motivo ? texto(faq.motivo, 200) : 'Estou vendendo porque não uso mais.');
  if (/menor preco|ultimo preco|desconto|abaixa|melhor preco/.test(m)) return resp(minimo && anuncio && minimo < anuncio ? `Consigo fazer por R$ ${Math.max(minimo, Math.round(((minimo + anuncio) / 2) / 5) * 5).toFixed(2).replace('.', ',')} para fechar hoje.` : 'O preço já está bem abaixo do novo. Quanto você ofereceria?');
  return resp('Oi! Obrigado pelo interesse. Pode perguntar o que precisar.');
}

const LER_ITEM = `Você vê a foto de UM objeto que a pessoa quer vender. Responda SÓ com JSON:
{"nome":"","marca":"","modelo":"","estado":"novo|otimo|bom|usado|defeito","titulo":"até 60 letras, com marca e modelo se aparecerem","descricao":"2 a 4 frases simples sobre o que se vê (cor, tamanho aparente, acessórios, marcas de uso)"}
Não invente marca, modelo ou defeito que não aparecem. Não dê preço. Não copie dados pessoais que apareçam na foto.`;

function validarItem(b) {
  const nome = texto(b.nome, 80); if (!nome) return { erro: 'Dê um nome ao item.' };
  const estado = ESTADOS[b.estado] ? b.estado : 'bom';
  const preco_anuncio = num(b.preco_anuncio), preco_minimo = num(b.preco_minimo);
  if (preco_anuncio != null && !(preco_anuncio > 0)) return { erro: 'Preço do anúncio inválido.' };
  if (preco_minimo != null && preco_anuncio != null && preco_minimo > preco_anuncio) return { erro: 'O mínimo não pode ser maior que o preço do anúncio.' };
  const valor_pago = num(b.valor_pago);
  const status = ['rascunho', 'anunciado', 'vendido'].includes(b.status) ? b.status : 'rascunho';
  const faq = {}; for (const k of ['entrega', 'troca', 'garantia', 'motivo']) { const v = texto(b['faq_' + k] ?? (b.faq && b.faq[k]), 200); if (v) faq[k] = v; }
  return { item: { nome, titulo: texto(b.titulo, 60) || null, descricao: texto(b.descricao, 600) || null, estado, valor_pago: valor_pago > 0 ? r2(valor_pago) : null, comprado_em: /^\d{4}-\d{2}-\d{2}$/.test(String(b.comprado_em || '')) ? b.comprado_em : null,
    preco_anuncio: preco_anuncio ? r2(preco_anuncio) : null, preco_minimo: preco_minimo ? r2(preco_minimo) : null, status, vendido_por: status === 'vendido' && num(b.vendido_por) > 0 ? r2(num(b.vendido_por)) : null, origem_id: texto(b.origem_id, 80) || null, faq } };
}

const ACOES = ['vender_listar', 'vender_salvar', 'vender_apagar', 'vender_foto', 'vender_negociar'];
async function agirVender(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const hoje = new Date(Date.parse(c.agoraIso) - 3 * 3600000).toISOString().slice(0, 10);
  const col = c.base.collection('vendas_itens');
  const b = body || {};
  const comPreco = (it) => { const idade = it.comprado_em ? meses(it.comprado_em.slice(0, 7), hoje.slice(0, 7)) : 12; const p = precoEstimado(it.valor_pago, idade, it.estado); return { ...it, preco: p, anuncio: montarAnuncio({ ...it, preco_anuncio: it.preco_anuncio || (p && p.sugerido) }), links: linksPesquisa(it.titulo || it.nome) }; };
  if (acao === 'vender_listar') {
    const itens = (await c.listar(col)).map(comPreco);
    const vendidos = itens.filter((x) => x.status === 'vendido');
    return [200, { itens: itens.sort((a, z) => String(a.status).localeCompare(String(z.status))), sugestoes: itensParados(await c.listar(c.base.collection('lancamentos')), hoje, itens),
      ja_vendido: r2(vendidos.reduce((t, x) => t + (Number(x.vendido_por) || 0), 0)), aviso: 'Preço estimado pela idade e pelo estado. Compare com anúncios parecidos antes de anunciar.' }];
  }
  if (acao === 'vender_apagar') { const id = texto(b.id, 80); if (!id) return [400, { error: 'Diga qual item apagar.' }]; await col.doc(id).delete(); return [200, { ok: true }]; }
  if (acao === 'vender_salvar') {
    const v = validarItem(b); if (v.erro) return [400, { error: v.erro }];
    const id = texto(b.id, 80) || `item_${Date.parse(c.agoraIso)}_${Math.random().toString(36).slice(2, 6)}`;
    await col.doc(id).set({ ...v.item, id, atualizado_em: c.agoraIso }); return [200, { ok: true, id, item: comPreco({ ...v.item, id }) }];
  }
  if (acao === 'vender_negociar') {
    const s = await col.doc(texto(b.id, 80)).get(); if (!s || !s.exists) return [404, { error: 'Item não encontrado.' }];
    const msg = texto(b.mensagem, 500); if (!msg) return [400, { error: 'Cole a mensagem do comprador.' }];
    return [200, { ...negociar(comPreco(s.data()), msg), aviso: 'É só uma sugestão: você copia, ajusta e envia. O app nunca fecha a venda.' }];
  }
  // vender_foto (F78)
  const im = c.lerImagens(b.imagens); if (!im.ok) return [400, { error: im.erro }];
  const perguntar = c.deps.perguntarVisao || ((img, s) => require('./visao').perguntarVisao(c.deps, img, s));
  let j = null; try { const t = await perguntar(im.imagens[0], LER_ITEM); j = t && c.extrairJson(t); } catch { j = null; }
  if (!j || !texto(j.nome || j.titulo)) return [422, { error: 'Não consegui reconhecer o item nesta foto. Tente outra foto ou preencha à mão.' }];
  const rasc = { nome: texto(j.nome || j.titulo, 80), titulo: texto(j.titulo, 60) || null, descricao: texto([j.marca && `Marca: ${j.marca}.`, j.modelo && `Modelo: ${j.modelo}.`, j.descricao].filter(Boolean).join(' '), 600) || null, estado: ESTADOS[j.estado] ? j.estado : 'bom' };
  return [200, { rascunho: rasc, links: linksPesquisa(rasc.titulo || rasc.nome), aviso: 'A IA só descreve a foto. Confira o texto e informe quanto pagou para eu estimar o preço.' }];
}

module.exports = { agirVender, precoEstimado, itensParados, negociar, montarAnuncio };
