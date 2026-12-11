'use strict';
// Dólar e euro (dono 11/12/2026): "dicas de como investir em dólar, euro, para proteger meu patrimônio também no
// exterior, e conseguir juntar dólares e euros para viagens".
// - Cotação do dia (AwesomeAPI, grátis e sem chave; reserva: Yahoo). Nunca inventa cotação: sem fonte, avisa.
// - Quanto do patrimônio já está atrelado a moeda estrangeira (ETFs internacionais e BDRs da carteira, contas em
//   USD/EUR) — é um FATO calculado dos dados da pessoa, não uma recomendação.
// - Cofres em moeda para viagem: meta, compras aos poucos, preço médio, quanto falta e quanto guardar por mês.
// - Dicas EDUCATIVAS: opções, custos e cuidados. Não é recomendação de investimento: o app não é consultor e não diz
//   quanto nem o que comprar (regra: sem conselho financeiro personalizado).
const crypto = require('crypto');

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v) => { if (v === '' || v == null) return null; const n = typeof v === 'number' ? v : Number(String(v).replace(/[R$US€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const MOEDAS = ['USD', 'EUR'];
const NOME_MOEDA = { USD: 'dólar', EUR: 'euro' };
const AVISO = 'Conteúdo educativo. Não é recomendação de investimento: o Kernex Finance não é consultor e não diz quanto nem o que comprar. Para decidir, fale com um profissional certificado (CFP ou CEA) e confira impostos e taxas atuais.';

// ETFs da B3 que acompanham índices de fora (variação do índice + da moeda). Lista fechada e conferível.
const ETF_EXTERIOR = new Set(['IVVB11', 'SPXI11', 'SPXR11', 'NASD11', 'WRLD11', 'ACWI11', 'EURP11', 'XINA11', 'USTK11', 'TECK11']);
const CRIPTO = new Set(['HASH11', 'QBTC11', 'ETHE11', 'BITH11', 'DEFI11']);
const ehBDR = (tk) => /^[A-Z]{4}3[2-5]$|^[A-Z]{4}39$/.test(tk);

let cacheCot = null; // { em, dados }
async function cotacoes(f, agora = new Date()) {
  if (cacheCot && agora.getTime() - cacheCot.em < 5 * 60000) return cacheCot.dados;
  const out = {};
  try {
    const r = await f('https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL', { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    for (const m of MOEDAS) {
      const x = j[`${m}BRL`];
      const v = x && Number(x.bid);
      if (v > 0) out[m] = { moeda: m, compra: r2(Number(x.ask) || v), venda: r2(v), variacao_pct: Number(x.pctChange) || 0, data_hora: x.timestamp ? new Date(Number(x.timestamp) * 1000).toISOString() : agora.toISOString(), fonte: 'AwesomeAPI (comercial)' };
    }
  } catch (e) { /* tenta a reserva */ }
  for (const m of MOEDAS) {
    if (out[m]) continue;
    try {
      const r = await f(`https://query1.finance.yahoo.com/v8/finance/chart/${m}BRL=X?range=1d&interval=1d`, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const meta = ((((await r.json()) || {}).chart || {}).result || [])[0];
      const v = meta && meta.meta && Number(meta.meta.regularMarketPrice);
      if (v > 0) out[m] = { moeda: m, compra: r2(v), venda: r2(v), variacao_pct: null, data_hora: meta.meta.regularMarketTime ? new Date(meta.meta.regularMarketTime * 1000).toISOString() : agora.toISOString(), fonte: 'Yahoo Finance (comercial)' };
    } catch (e) { /* sem cotação desta moeda */ }
  }
  if (Object.keys(out).length) cacheCot = { em: agora.getTime(), dados: out };
  return out;
}

/** Quanto do patrimônio está atrelado a moeda estrangeira, com a origem de cada parte. */
function exposicao({ carteira = [], contas = [] }, cot) {
  const partes = { etf_exterior: 0, bdr: 0, cripto: 0, contas_moeda: 0 };
  let total = 0;
  for (const it of carteira) {
    const v = Number(it.valor) || 0; total += v;
    const tk = String(it.ticker || '').toUpperCase();
    if (ETF_EXTERIOR.has(tk) || it.tipo === 'exterior') partes.etf_exterior += v;
    else if (ehBDR(tk)) partes.bdr += v;
    else if (CRIPTO.has(tk) || it.tipo === 'cripto') partes.cripto += v;
  }
  const semCotacao = [];
  for (const k of contas) {
    const m = String(k.moeda || 'BRL').toUpperCase();
    const s = Number(k.saldo) || 0;
    if (m === 'BRL') { total += s; continue; }
    const c = cot[m];
    if (!c) { semCotacao.push(m); continue; }
    const emReais = s * c.venda; partes.contas_moeda += emReais; total += emReais;
  }
  const exterior = partes.etf_exterior + partes.bdr + partes.contas_moeda;
  return {
    total: r2(total), exterior: r2(exterior), exterior_pct: total > 0 ? Math.round((exterior / total) * 1000) / 10 : 0,
    cripto: r2(partes.cripto), partes: { etf_exterior: r2(partes.etf_exterior), bdr: r2(partes.bdr), contas_moeda: r2(partes.contas_moeda) },
    sem_cotacao: [...new Set(semCotacao)],
    observacao: 'Conta como exterior: ETFs da B3 que seguem índices de fora, BDRs e contas em dólar/euro. Cripto aparece à parte. Ações e fundos brasileiros não entram.',
  };
}

/** Cofre em moeda: guardado, preço médio, falta, aporte mensal para chegar na data. */
function resumoCofre(c, cot, agora = new Date()) {
  const compras = Array.isArray(c.compras) ? c.compras : [];
  const guardado = compras.reduce((t, x) => t + (Number(x.valor_moeda) || 0), 0);
  const pagoReais = compras.reduce((t, x) => t + (Number(x.valor_moeda) || 0) * (Number(x.cotacao) || 0), 0);
  const precoMedio = guardado > 0 ? pagoReais / guardado : null;
  const meta = Number(c.meta) || 0;
  const falta = Math.max(0, meta - guardado);
  const ct = cot[c.moeda];
  let meses = null;
  if (c.data_alvo) {
    const alvo = new Date(c.data_alvo + 'T12:00:00Z');
    meses = Math.max(0, (alvo.getUTCFullYear() - agora.getUTCFullYear()) * 12 + (alvo.getUTCMonth() - agora.getUTCMonth()));
  }
  const porMes = falta > 0 && meses ? falta / meses : null;
  return {
    id: c.id, nome: c.nome, moeda: c.moeda, meta: r2(meta), data_alvo: c.data_alvo || null,
    guardado: r2(guardado), falta: r2(falta), pct: meta > 0 ? Math.min(100, Math.round((guardado / meta) * 100)) : 0,
    preco_medio: precoMedio ? Math.round(precoMedio * 10000) / 10000 : null, pago_reais: r2(pagoReais),
    vale_hoje_reais: ct ? r2(guardado * ct.venda) : null, falta_reais_hoje: ct ? r2(falta * ct.compra) : null,
    meses_restantes: meses, por_mes_moeda: porMes != null ? r2(porMes) : null, por_mes_reais_hoje: porMes != null && ct ? r2(porMes * ct.compra) : null,
    compras: compras.map((x, i) => ({ i, data: x.data, valor_moeda: r2(x.valor_moeda), cotacao: Number(x.cotacao), onde: x.onde || null })),
  };
}

/** Dicas educativas. A única parte "sua" é o fato calculado (exposição atual); o resto vale para qualquer pessoa. */
function dicas(exp, cofres) {
  const fatos = [];
  if (exp.total > 0) fatos.push(exp.exterior > 0 ? `Hoje ${String(exp.exterior_pct).replace('.', ',')}% do que está cadastrado (R$ ${exp.exterior.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) acompanha moeda estrangeira.` : 'Hoje nada do que está cadastrado acompanha moeda estrangeira: todo o patrimônio cadastrado está em reais.');
  if (exp.cripto > 0) fatos.push(`R$ ${exp.cripto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} estão em ETFs de cripto, que oscilam muito e não são proteção cambial estável.`);
  for (const c of cofres) if (c.meses_restantes != null && c.por_mes_moeda) fatos.push(`Para o cofre "${c.nome}" chegar na meta até ${c.data_alvo.slice(5, 7)}/${c.data_alvo.slice(0, 4)}, faltam ${c.moeda} ${c.falta.toLocaleString('pt-BR')} — cerca de ${c.moeda} ${c.por_mes_moeda.toLocaleString('pt-BR')} por mês.`);
  return {
    fatos,
    protecao: [
      { titulo: 'ETFs internacionais na B3', texto: 'Comprados na corretora comum, em reais (ex.: ETFs que seguem o S&P 500, o mundo ou a Europa). Sobem e descem com o índice de fora e com a moeda. Cuidados: taxa de administração do ETF e imposto de 15% sobre o ganho na venda, sem a isenção de R$ 20 mil das ações.' },
      { titulo: 'BDRs', texto: 'Recibos de ações estrangeiras negociados na B3. Dão exposição a empresas de fora e ao dólar sem abrir conta no exterior. Cuidados: liquidez menor em alguns e tributação própria; confira antes de comprar.' },
      { titulo: 'Fundos cambiais', texto: 'Fundos que acompanham o dólar ou o euro. Simples de aplicar, mas têm taxa de administração e come-cotas, o que tira parte do resultado.' },
      { titulo: 'Conta e investimentos no exterior', texto: 'Conta em corretora ou banco de fora (ou conta global), com dinheiro de verdade em dólar/euro. Cuidados: IOF e spread na remessa (confira a alíquota atual), e declarar no Imposto de Renda — desde 2024 há regra própria para aplicações no exterior.' },
      { titulo: 'Diversificar não é apostar na moeda', texto: 'Proteção no exterior serve para não depender só da economia brasileira. A cotação sobe e desce; quem compra aos poucos, ao longo do tempo, evita acertar ou errar o "dia certo".' },
    ],
    viagem: [
      { titulo: 'Compre aos poucos', texto: 'Comprar um pouco por mês faz o preço médio — registre cada compra no cofre e o app calcula. Deixar tudo para a véspera é ficar refém da cotação daquele dia.' },
      { titulo: 'Compare o VET', texto: 'O Valor Efetivo Total (VET) junta cotação, tarifas e IOF. É ele que diz qual opção sai mais barata — não só a cotação anunciada.' },
      { titulo: 'Cartão de conta global x cartão de crédito', texto: 'O cartão de débito de conta global em moeda costuma ter IOF menor e cotação do dia da recarga; no cartão de crédito internacional a cotação é a do dia da fatura e o IOF costuma ser maior. Confira as alíquotas atuais.' },
      { titulo: 'Evite trocar no aeroporto', texto: 'Casas de câmbio de aeroporto costumam ter o spread mais alto. Leve um pouco de dinheiro em espécie e o resto no cartão em moeda.' },
    ],
    aviso: AVISO,
  };
}

function validarCofre(b) {
  const nome = txt(b.nome, 60); if (!nome) return { erro: 'Dê um nome ao cofre (ex.: Viagem Europa).' };
  const moeda = String(b.moeda || '').toUpperCase(); if (!MOEDAS.includes(moeda)) return { erro: 'Escolha dólar (USD) ou euro (EUR).' };
  const meta = num(b.meta); if (!(meta > 0)) return { erro: 'Informe a meta na moeda (ex.: 3000).' };
  const data = txt(b.data_alvo, 10); if (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Data da viagem inválida.' };
  return { item: { nome, moeda, meta: r2(meta), data_alvo: data || null } };
}

const ACOES = ['cambio_resumo', 'cambio_cofre_salvar', 'cambio_cofre_apagar', 'cambio_compra_registrar', 'cambio_compra_apagar'];

async function agirCambio(acao, body, c) {
  if (!ACOES.includes(acao)) return null;
  const { base, listar, agoraIso } = c;
  const col = base.collection('cofres_moeda');
  const f = (c.deps && c.deps.fetch) || ((...a) => fetch(...a));
  const agora = new Date(agoraIso);
  if (acao === 'cambio_cofre_salvar') {
    const v = validarCofre(body || {}); if (v.erro) return [400, { error: v.erro }];
    const id = txt(body.id, 60) || 'cm-' + crypto.randomBytes(5).toString('hex');
    const s = await col.doc(id).get(); const velho = s && s.exists ? s.data() : {};
    await col.doc(id).set({ ...velho, ...v.item, id, compras: velho.compras || [], criado_em: velho.criado_em || agoraIso, atualizado_em: agoraIso });
    return [200, { ok: true, id }];
  }
  if (acao === 'cambio_cofre_apagar') {
    const id = txt(body.id, 60); if (!id) return [400, { error: 'Diga qual cofre apagar.' }];
    await col.doc(id).delete(); return [200, { ok: true }];
  }
  if (acao === 'cambio_compra_registrar') {
    const id = txt(body.id, 60); const valor = num(body.valor_moeda); const cot = num(body.cotacao);
    if (!id) return [400, { error: 'Diga qual cofre.' }];
    if (!(valor > 0)) return [400, { error: 'Informe quanto comprou na moeda.' }];
    if (!(cot > 0) || cot > 100) return [400, { error: 'Informe a cotação que você pagou (R$ por 1 unidade da moeda, com o VET).' }];
    const s = await col.doc(id).get(); if (!s || !s.exists) return [404, { error: 'Cofre não encontrado.' }];
    const cf = s.data(); const data = /^\d{4}-\d{2}-\d{2}$/.test(String(body.data || '')) ? body.data : agoraIso.slice(0, 10);
    await col.doc(id).set({ ...cf, compras: [...(cf.compras || []), { data, valor_moeda: r2(valor), cotacao: Math.round(cot * 10000) / 10000, onde: txt(body.onde, 60) || null }], atualizado_em: agoraIso });
    return [200, { ok: true }];
  }
  if (acao === 'cambio_compra_apagar') {
    const id = txt(body.id, 60); const i = Number(body.i);
    const s = await col.doc(id).get(); if (!s || !s.exists) return [404, { error: 'Cofre não encontrado.' }];
    const cf = s.data(); const compras = (cf.compras || []).slice();
    if (!(Number.isInteger(i) && i >= 0 && i < compras.length)) return [400, { error: 'Compra não encontrada.' }];
    compras.splice(i, 1); await col.doc(id).set({ ...cf, compras, atualizado_em: agoraIso });
    return [200, { ok: true }];
  }
  // cambio_resumo
  const [cot, carteira, contas, cofresDoc] = await Promise.all([cotacoes(f, agora).catch(() => ({})), listar(base.collection('carteira')), listar(base.collection('contas')), listar(col)]);
  const exp = exposicao({ carteira, contas }, cot);
  const cofres = cofresDoc.map((x) => resumoCofre(x, cot, agora)).sort((a, b) => String(a.data_alvo || '9').localeCompare(String(b.data_alvo || '9')));
  return [200, { cotacoes: cot, sem_cotacao: !Object.keys(cot).length, exposicao: exp, cofres, dicas: dicas(exp, cofres), aviso: AVISO }];
}

/** Resposta curta do assistente para perguntas sobre dólar, euro, câmbio ou exterior. */
async function responderAssistente(texto, c) {
  const r = await agirCambio('cambio_resumo', {}, c);
  const d = r[1];
  const cot = Object.values(d.cotacoes).map((x) => `${NOME_MOEDA[x.moeda]} R$ ${x.venda.toFixed(2).replace('.', ',')}`).join(' · ');
  const partes = [cot ? `Cotação agora: ${cot}.` : 'Não consegui a cotação agora.', ...d.dicas.fatos.slice(0, 2)];
  partes.push('Na aba "Dólar e euro" estão as formas de se proteger no exterior (com custos e cuidados) e os cofres em moeda para viagem, com preço médio e quanto guardar por mês.');
  return { resposta: partes.join(' ') + ' ' + AVISO, aba: 'cambio' };
}

module.exports = { agirCambio, responderAssistente, cotacoes, exposicao, resumoCofre, dicas, validarCofre, AVISO, _limpar: () => { cacheCot = null; } };
