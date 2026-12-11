'use strict';
// Monitor de leilões (F61–F70, compilado de ideias de 10/12/2026). Acompanha, calcula e alerta. NUNCA dá lance,
// não se habilita, não compra e não reserva: qualquer automação de lance está fora do escopo.
// Regras de aceite: todo total mostra a decomposição e cada parcela diz a fonte ("informado", "edital" ou
// "estimativa"); dano estrutural crítico nunca recebe selo verde; imóvel sem dado de ocupação nunca aparece como
// desocupado ("ocupação não confirmada"). Os filtros (cidades, modelos, tetos) são do usuário, na tela — nada fixo aqui.
// Fontes: lista pública da Caixa (CSV por UF) para imóveis; carros entram pelo link do lote que a pessoa cola
// (não raspamos site de leiloeiro); referência de preço do carro pela Tabela FIPE (API pública parallelum).
const crypto = require('crypto');

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v) => { if (v === '' || v == null) return null; const n = typeof v === 'number' ? v : Number(String(v).replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const COMISSAO_PADRAO = 5; // % — quando o edital não diz, entra como estimativa
const ITBI_CARTORIO_PCT = 5; // % sobre o lance, imóvel — sempre rotulado como estimativa
const MIN_ALERTA_FIM = 135; // 2 h 15 min

/** Custo total do lote com a decomposição. Cada parcela tem a fonte. */
function custoTotal(l, lance) {
  const lc = num(lance != null ? lance : l.lance_atual) || 0;
  const partes = [{ nome: 'Lance', valor: r2(lc), fonte: 'informado' }];
  const temCom = num(l.comissao_pct) != null;
  const com = temCom ? num(l.comissao_pct) : COMISSAO_PADRAO;
  partes.push({ nome: `Comissão do leiloeiro (${String(com).replace('.', ',')}%)`, valor: r2(lc * com / 100), fonte: temCom ? 'edital' : 'estimativa' });
  if (l.tipo === 'carro') {
    if (num(l.patio)) partes.push({ nome: 'Taxa de pátio', valor: r2(num(l.patio)), fonte: 'informado' });
    if (num(l.logistica_estimada)) partes.push({ nome: 'Logística até a cidade', valor: r2(num(l.logistica_estimada)), fonte: 'estimativa' });
    if (num(l.doc_estimada)) partes.push({ nome: 'Documentação', valor: r2(num(l.doc_estimada)), fonte: 'estimativa' });
  } else {
    const temItbi = num(l.itbi_pct) != null;
    const pct = temItbi ? num(l.itbi_pct) : ITBI_CARTORIO_PCT;
    partes.push({ nome: `ITBI e cartório (${String(pct).replace('.', ',')}%)`, valor: r2(lc * pct / 100), fonte: temItbi ? 'informado' : 'estimativa' });
    if (num(l.doc_estimada)) partes.push({ nome: 'Documentação e outros', valor: r2(num(l.doc_estimada)), fonte: 'estimativa' });
    if (num(l.desocupacao_estimada)) partes.push({ nome: 'Desocupação', valor: r2(num(l.desocupacao_estimada)), fonte: 'estimativa' });
  }
  return { total: r2(partes.reduce((t, p) => t + p.valor, 0)), partes };
}

/** Limite do custo total: o menor entre referência × (1 − margem alvo) e o teto total da busca. */
function limiteTotal(l, cfg = {}) {
  const ref = num(l.referencia_mercado) || (l.tipo === 'imovel' ? num(l.avaliacao) : null);
  const margem = num(cfg.margem_pct) != null ? num(cfg.margem_pct) : 15;
  const tetos = [];
  if (ref) tetos.push(ref * (1 - margem / 100));
  const tt = num(l.tipo === 'imovel' ? cfg.teto_total_imovel : cfg.teto_total_carro);
  if (tt) tetos.push(tt);
  return tetos.length ? r2(Math.min(...tetos)) : null;
}

/** Teto de lance (F65): o maior lance (múltiplo de R$ 100) cujo custo total cabe no limite. */
function tetoLance(l, cfg = {}) {
  const limite = limiteTotal(l, cfg);
  if (!limite) return null;
  const base = custoTotal(l, 0).total; // parte fixa (pátio, logística, documentação)
  const variavel = custoTotal(l, 1000).total - base; // custo por R$ 1.000 de lance
  const lance = Math.floor(((limite - base) / (variavel / 1000)) / 100) * 100;
  if (!(lance > 0)) return { teto_lance: 0, teto_total: base, limite };
  return { teto_lance: lance, teto_total: custoTotal(l, lance).total, limite };
}

/** Checklist de risco (F69) e score 0–100 com motivos (F63). */
function avaliar(l, cfg = {}) {
  const rk = l.riscos || {};
  const motivos = []; let score = 50; let critico = false;
  const { total } = custoTotal(l);
  const ref = num(l.referencia_mercado) || (l.tipo === 'imovel' ? num(l.avaliacao) : null);
  if (ref && total > 0) {
    const d = 1 - total / ref;
    const pts = Math.max(-30, Math.min(50, Math.round(d * 200)));
    score += pts;
    motivos.push(d >= 0 ? `Custo total ${Math.round(d * 100)}% abaixo da ${num(l.referencia_mercado) ? 'referência de mercado' : 'avaliação'}.` : `Custo total ${Math.round(-d * 100)}% ACIMA da referência.`);
  } else motivos.push('Sem referência de preço (FIPE, mercado ou avaliação): o desconto não foi calculado.');
  if (rk.estrutural) { critico = true; motivos.push('Dano estrutural (longarina, caixa de roda, coluna): risco crítico.'); }
  if (rk.sinistro) { critico = true; score -= 15; motivos.push('Histórico de sinistro.'); }
  if (rk.dividas) { score -= 10; motivos.push('Dívidas do bem (IPVA, multas, condomínio, IPTU) a conferir.'); }
  if (rk.documentacao) { score -= 10; motivos.push('Documentação pendente.'); }
  if (l.tipo === 'imovel') {
    if (rk.ocupacao === 'ocupado') { score -= 20; motivos.push('Imóvel ocupado: desocupação por conta do comprador.'); }
    else if (rk.ocupacao !== 'desocupado') { score -= 10; motivos.push('Ocupação não confirmada: a desocupação pode ficar por conta do comprador.'); }
  }
  if (rk.visita === false) { score -= 5; motivos.push('Sem visita possível.'); }
  const t = tetoLance(l, cfg);
  if (t && num(l.lance_atual) > t.teto_lance) motivos.push('O lance atual já passou do teto recomendado.');
  if (critico && rk.estrutural) score = Math.min(score, 30);
  score = Math.max(0, Math.min(100, score));
  const cor = critico ? (score >= 40 ? 'amarelo' : 'vermelho') : score >= 70 ? 'verde' : score >= 40 ? 'amarelo' : 'vermelho';
  const recomendacao = rk.estrutural ? 'Não passe do lance inicial.' : t ? `Pare em R$ ${t.teto_lance.toLocaleString('pt-BR')} de lance (R$ ${t.teto_total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} no total).` : 'Informe a referência de preço para calcular o teto.';
  return { score, cor, motivos, recomendacao, critico };
}

/** Simulador de revenda (F68). */
function revenda(l) {
  const rv = l.revenda || {};
  const venda = num(rv.preco_venda) || num(l.referencia_mercado) || (l.tipo === 'imovel' ? num(l.avaliacao) : null);
  if (!venda) return null;
  const { total } = custoTotal(l);
  const reparo = num(rv.reparo) || 0; const anuncio = num(rv.anuncio) || 0;
  const lucro = r2(venda - total - reparo - anuncio);
  return { preco_venda: r2(venda), fonte_preco: num(rv.preco_venda) ? 'informado' : 'referência (estimativa)', custo_total: total, reparo: r2(reparo), anuncio: r2(anuncio), lucro, margem_pct: total ? Math.round((lucro / (total + reparo + anuncio)) * 1000) / 10 : null, meses: num(rv.meses) || null };
}

/** Comparador leilão × mercado (F70). */
function comparar(l) {
  const ref = num(l.referencia_mercado) || (l.tipo === 'imovel' ? num(l.avaliacao) : null);
  if (!ref) return null;
  const { total } = custoTotal(l);
  return { referencia: r2(ref), fonte: l.referencia_fonte || (num(l.referencia_mercado) ? 'informado' : 'avaliação do edital'), diferenca: r2(ref - total), diferenca_pct: Math.round(((ref - total) / ref) * 1000) / 10 };
}

/** Alertas (F66). Devolve os alertas novos e as marcas para gravar no lote (avisar uma vez). */
function alertasDoLote(l, cfg, agora) {
  const out = []; const marcas = {}; const ja = l.alertas_enviados || {};
  const a = avaliar(l, cfg); const t = tetoLance(l, cfg);
  const minRest = l.encerra_em ? (Date.parse(l.encerra_em) - agora.getTime()) / 60000 : null;
  const scoreMin = num(cfg.score_min) != null ? num(cfg.score_min) : 70;
  const aberto = !l.status || l.status === 'aberto';
  if (aberto && !ja.novo && a.score >= scoreMin && !a.critico) { out.push({ tipo: 'novo', texto: `Lote bom: ${l.titulo} (nota ${a.score}).` }); marcas.novo = true; }
  if (aberto && t && minRest != null && minRest > 0 && minRest <= MIN_ALERTA_FIM && num(l.lance_atual) <= t.teto_lance && !ja.fim) {
    out.push({ tipo: 'encerrando', texto: `${l.titulo}: encerra em ${Math.round(minRest)} min e o lance ainda está abaixo do teto.` }); marcas.fim = true;
  }
  if (aberto && t && num(l.lance_atual) > t.teto_lance && !ja.passou) { out.push({ tipo: 'passou_teto', texto: `${l.titulo}: o lance passou do teto. Paramos de recomendar este lote.` }); marcas.passou = true; }
  if ((l.status === 'vendido' || l.status === 'encerrado') && num(l.preco_final) && !ja.encerrado) {
    out.push({ tipo: 'encerrado', texto: `${l.titulo}: vendido por R$ ${num(l.preco_final).toLocaleString('pt-BR')}${t ? ` (${num(l.preco_final) > t.teto_lance ? 'acima' : 'dentro'} do teto de R$ ${t.teto_lance.toLocaleString('pt-BR')})` : ''}.` }); marcas.encerrado = true;
  }
  return { alertas: out, marcas };
}

/** Lista pública da Caixa (CSV ';', latin1). Só as colunas que existem: nº, UF, cidade, bairro, endereço, preço, avaliação, desconto, financiamento, descrição, modalidade, link. */
function lerCaixa(csv) {
  const out = [];
  for (const linha of String(csv || '').split(/\r?\n/)) {
    const c = linha.split(';').map((x) => x.trim());
    if (c.length < 12 || !/^\d{6,}$/.test(c[0])) continue;
    const area = /([\d.]+) de área privativa/.exec(c[9]); const tipo = (c[9].split(',')[0] || '').trim();
    out.push({ lote_id_externo: c[0], uf: c[1], cidade: c[2], bairro: c[3], endereco: c[4], lance_atual: num(c[5]), avaliacao: num(c[6]), desconto_pct: num(c[7]),
      financiamento: /sim/i.test(c[8]), descricao: c[9], tipo_imovel: tipo, area_m2: area ? Number(area[1]) : null, tipo_venda: c[10], url_original: c[11] });
  }
  return out;
}

function filtrarCaixa(lista, cfg) {
  const cidades = (cfg.cidades || []).map(norm).filter(Boolean);
  const bairros = (cfg.bairros || []).map(norm).filter(Boolean);
  const teto = num(cfg.teto_lance_imovel);
  // Bate a cidade OU o bairro (ex.: cidade 'Santo André' ou bairro 'Mooca' dentro de São Paulo), até o teto do lance.
  return lista.filter((x) => (cidades.includes(norm(x.cidade)) || bairros.some((b) => norm(x.bairro).includes(b))) && (!teto || (x.lance_atual && x.lance_atual <= teto)));
}

function validarConfig(b) {
  const lista = (v, n) => (Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)).map((x) => txt(x, 60)).filter(Boolean).slice(0, n);
  const n0 = (v) => { const n = num(v); return n != null && n >= 0 ? n : null; };
  return { modelos: lista(b.modelos, 30), ano_min: n0(b.ano_min), uf: txt(b.uf || 'SP', 2).toUpperCase(), cidades: lista(b.cidades, 30), bairros: lista(b.bairros, 30),
    teto_total_carro: n0(b.teto_total_carro), teto_total_imovel: n0(b.teto_total_imovel), teto_lance_imovel: n0(b.teto_lance_imovel),
    margem_pct: n0(b.margem_pct), score_min: n0(b.score_min) };
}

function validarLote(b) {
  const tipo = b.tipo === 'imovel' ? 'imovel' : 'carro';
  const titulo = txt(b.titulo, 120);
  if (!titulo) return { erro: 'Dê um nome ao lote (ex.: HB20S 1.6 2019).' };
  const lance = num(b.lance_atual);
  if (!(lance > 0)) return { erro: 'Informe o lance atual.' };
  const url = txt(b.url_original, 400);
  if (url && !/^https:\/\//i.test(url)) return { erro: 'O link do lote precisa começar com https://.' };
  const enc = txt(b.encerra_em, 30);
  const rk = b.riscos || {};
  return { item: { tipo, titulo, origem: txt(b.origem, 40) || 'manual', leiloeiro: txt(b.leiloeiro, 60) || null, lote_id_externo: txt(b.lote_id_externo, 40) || null,
    ano: num(b.ano), modelo: txt(b.modelo, 60) || null, cidade: txt(b.cidade, 60) || null, bairro: txt(b.bairro, 60) || null,
    lance_atual: r2(lance), avaliacao: num(b.avaliacao), referencia_mercado: num(b.referencia_mercado), referencia_fonte: txt(b.referencia_fonte, 80) || null,
    comissao_pct: num(b.comissao_pct), patio: num(b.patio), logistica_estimada: num(b.logistica_estimada), doc_estimada: num(b.doc_estimada), itbi_pct: num(b.itbi_pct), desocupacao_estimada: num(b.desocupacao_estimada),
    encerra_em: enc && !Number.isNaN(Date.parse(enc)) ? new Date(Date.parse(enc)).toISOString() : null, url_original: url || null,
    status: ['aberto', 'encerrado', 'vendido'].includes(b.status) ? b.status : 'aberto', preco_final: num(b.preco_final),
    riscos: { estrutural: !!rk.estrutural, sinistro: !!rk.sinistro, dividas: !!rk.dividas, documentacao: !!rk.documentacao,
      ocupacao: ['ocupado', 'desocupado'].includes(rk.ocupacao) ? rk.ocupacao : null, visita: rk.visita === false ? false : rk.visita === true ? true : null },
    revenda: { preco_venda: num((b.revenda || {}).preco_venda), reparo: num((b.revenda || {}).reparo), anuncio: num((b.revenda || {}).anuncio), meses: num((b.revenda || {}).meses) } } };
}

function enriquecer(l, cfg) {
  return { ...l, custo: custoTotal(l), teto: tetoLance(l, cfg), avaliacao_lote: avaliar(l, cfg), revenda_sim: revenda(l), comparador: comparar(l) };
}

/** Tabela FIPE pela API pública parallelum (sem chave). Acha marca, modelo (todas as palavras) e ano. */
async function fipe({ marca, modelo, ano }, f) {
  const B = 'https://parallelum.com.br/fipe/api/v1/carros';
  const j = async (u) => { const r = await f(u, { headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error('FIPE respondeu ' + r.status); return r.json(); };
  const marcas = await j(`${B}/marcas`);
  const m = marcas.find((x) => norm(x.nome) === norm(marca)) || marcas.find((x) => norm(x.nome).includes(norm(marca)));
  if (!m) return { erro: 'Marca não encontrada na FIPE.' };
  const mods = (await j(`${B}/marcas/${m.codigo}/modelos`)).modelos || [];
  const palavras = norm(modelo).split(' ').filter(Boolean);
  const cands = mods.filter((x) => palavras.every((p) => norm(x.nome).split(' ').some((w) => w.startsWith(p))));
  if (!cands.length) return { erro: 'Modelo não encontrado na FIPE. Escreva como na tabela (ex.: HB20S 1.6).' };
  for (const md of cands.slice(0, 5)) {
    const anos = await j(`${B}/marcas/${m.codigo}/modelos/${md.codigo}/anos`);
    const a = anos.find((x) => String(x.codigo).startsWith(String(ano)));
    if (!a) continue;
    const v = await j(`${B}/marcas/${m.codigo}/modelos/${md.codigo}/anos/${a.codigo}`);
    return { valor: num(v.Valor), modelo: v.Modelo, ano: v.AnoModelo, mes_referencia: v.MesReferencia, fonte: `Tabela FIPE (${v.MesReferencia || 'mês atual'})`, outros_modelos: cands.length - 1 };
  }
  return { erro: 'Ano não encontrado para esse modelo na FIPE.' };
}

const ACOES = ['leilao_listar', 'leilao_config_salvar', 'leilao_lote_salvar', 'leilao_lote_apagar', 'leilao_importar_caixa', 'leilao_fipe', 'leilao_encerrar', 'leilao_historico'];

async function agirLeiloes(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  const col = base.collection('leiloes'); const hist = base.collection('leiloes_vendidos');
  const lerCfg = async () => { const s = await base.collection('config').doc('leiloes').get(); return (s && s.exists && s.data()) || {}; };
  const deps = c.deps || {};
  const ff = deps.fetch || ((...a) => fetch(...a));
  const agora = new Date(agoraIso);

  if (acao === 'leilao_config_salvar') {
    const cfg = { ...validarConfig(body || {}), atualizado_em: agoraIso };
    await base.collection('config').doc('leiloes').set(cfg);
    return [200, { ok: true, config: cfg }];
  }
  if (acao === 'leilao_lote_salvar') {
    const v = validarLote(body || {});
    if (v.erro) return [400, { error: v.erro }];
    const id = txt(body.id, 60) || 'lt-' + crypto.createHash('sha1').update(v.item.tipo + '|' + (v.item.url_original || v.item.titulo + agoraIso)).digest('hex').slice(0, 16);
    const antes = await col.doc(id).get();
    const velho = antes && antes.exists ? antes.data() : {};
    await col.doc(id).set({ ...velho, ...v.item, id, alertas_enviados: velho.alertas_enviados || {}, criado_em: velho.criado_em || agoraIso, atualizado_em: agoraIso });
    return [200, { ok: true, id }];
  }
  if (acao === 'leilao_lote_apagar') {
    const id = txt(body.id, 60); if (!id) return [400, { error: 'Diga qual lote apagar.' }];
    await col.doc(id).delete();
    return [200, { ok: true }];
  }
  if (acao === 'leilao_encerrar') { // F67: registra o preço de martelo e guarda no histórico
    const id = txt(body.id, 60); const pf = num(body.preco_final);
    if (!id || !(pf > 0)) return [400, { error: 'Diga o lote e o preço final vendido.' }];
    const s = await col.doc(id).get(); if (!s || !s.exists) return [404, { error: 'Lote não encontrado.' }];
    const l = { ...s.data(), status: 'vendido', preco_final: r2(pf), encerrado_em: agoraIso };
    await col.doc(id).set(l);
    const cfg = await lerCfg(); const t = tetoLance(l, cfg);
    await hist.doc(id).set({ id, tipo: l.tipo, titulo: l.titulo, modelo: l.modelo, ano: l.ano, cidade: l.cidade, bairro: l.bairro, leiloeiro: l.leiloeiro || l.origem,
      data: agoraIso.slice(0, 10), preco_final: r2(pf), custo_total: custoTotal(l, pf).total, teto_lance: t ? t.teto_lance : null, referencia: num(l.referencia_mercado) || num(l.avaliacao) });
    return [200, { ok: true, diferenca_teto: t ? r2(pf - t.teto_lance) : null }];
  }
  if (acao === 'leilao_historico') {
    const q = norm(body.q);
    const lista = (await listar(hist)).filter((x) => !q || norm([x.titulo, x.modelo, x.bairro, x.cidade].join(' ')).includes(q)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    return [200, { vendidos: lista.slice(0, 200) }];
  }
  if (acao === 'leilao_fipe') {
    if (!txt(body.marca, 40) || !txt(body.modelo, 60) || !num(body.ano)) return [400, { error: 'Informe marca, modelo e ano.' }];
    try { const r = await fipe({ marca: body.marca, modelo: body.modelo, ano: num(body.ano) }, ff); return r.erro ? [404, { error: r.erro }] : [200, r]; }
    catch (e) { return [502, { error: 'A Tabela FIPE não respondeu agora. Tente de novo ou informe a referência à mão.' }]; }
  }
  if (acao === 'leilao_importar_caixa') { // F62
    const cfg = await lerCfg();
    if (!(cfg.cidades || []).length && !(cfg.bairros || []).length) return [400, { error: 'Configure as cidades ou bairros dos imóveis antes de buscar.' }];
    let csv;
    try {
      const r = await ff(`https://venda-imoveis.caixa.gov.br/listaweb/Lista_imoveis_${cfg.uf || 'SP'}.csv`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      csv = new TextDecoder('latin1').decode(await r.arrayBuffer());
    } catch (e) { return [502, { error: 'A lista da Caixa não respondeu agora. Tente mais tarde.' }]; }
    const achados = filtrarCaixa(lerCaixa(csv), cfg).slice(0, 200);
    let novos = 0;
    for (const x of achados) {
      const id = 'cx-' + x.lote_id_externo;
      const s = await col.doc(id).get(); const velho = s && s.exists ? s.data() : null;
      if (!velho) novos++;
      await col.doc(id).set({ ...(velho || {}), id, tipo: 'imovel', origem: 'Caixa (lista pública)', leiloeiro: 'Caixa', lote_id_externo: x.lote_id_externo,
        titulo: `${x.tipo_imovel || 'Imóvel'} · ${x.bairro} · ${x.cidade}`.slice(0, 120), cidade: x.cidade, bairro: x.bairro, endereco: x.endereco, area_m2: x.area_m2,
        descricao: x.descricao, tipo_venda: x.tipo_venda, financiamento: x.financiamento, lance_atual: x.lance_atual, avaliacao: x.avaliacao, url_original: x.url_original,
        status: (velho && velho.status) || 'aberto', riscos: (velho && velho.riscos) || { ocupacao: null }, revenda: (velho && velho.revenda) || {},
        alertas_enviados: (velho && velho.alertas_enviados) || {}, criado_em: (velho && velho.criado_em) || agoraIso, atualizado_em: agoraIso });
    }
    return [200, { ok: true, achados: achados.length, novos }];
  }
  // leilao_listar: lotes com custo, teto, score, revenda e comparador; gera os alertas e marca "já avisado".
  const cfg = await lerCfg();
  const lotes = await listar(col);
  const alertas = [];
  for (const l of lotes) {
    const r = alertasDoLote(l, cfg, agora);
    if (r.alertas.length) { alertas.push(...r.alertas.map((a) => ({ ...a, lote_id: l.id }))); await col.doc(l.id).set({ ...l, alertas_enviados: { ...(l.alertas_enviados || {}), ...r.marcas } }); }
  }
  const lista = lotes.map((l) => enriquecer(l, cfg)).sort((a, b) => (b.avaliacao_lote.score - a.avaliacao_lote.score) || String(a.encerra_em || '9').localeCompare(String(b.encerra_em || '9')));
  return [200, { config: cfg, lotes: lista, alertas, aviso: 'O monitor só acompanha e calcula. Ele não dá lance, não se habilita e não compra.' }];
}

module.exports = { agirLeiloes, custoTotal, tetoLance, avaliar, revenda, comparar, alertasDoLote, lerCaixa, filtrarCaixa, validarLote, validarConfig, fipe, limiteTotal };
