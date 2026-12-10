'use strict';
// Dono 03/12: "Tudooo deve ser automaticamente". Como Mobills/Organizze/Copilot: o que se repete entra sozinho e o que
// vem do banco entra sem digitar. Tudo grátis e sem senha de banco.
// 1) rotina_automatica (1x por dia, ao abrir o app e pelo GitHub Actions às 6h): contas fixas/assinaturas do mês viram
//    "previsto" na data de sempre; bancos (Meu Pluggy, se ligado) sincronizam; investimentos andam pela cotação/CDI.
// 2) Captura das notificações do banco (Automate grátis no Android / Atalhos no iPhone mandam o texto para o link pessoal): gasto e Pix entram
//    sozinhos, marcados "conferir". O link usa um código secreto só da pessoa (guardado só o hash).
const crypto = require('crypto');
const prv = require('./previsto');

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sem = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const diasNoMes = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };

/** Grupos que se repetem: mesmo lugar e tipo, valor parecido (±10%), em 3 meses diferentes ou mais (até 6 meses atrás). */
function fixasDoMes(lancs, hoje) {
  const mes = hoje.slice(0, 7);
  const [a, m] = mes.split('-').map(Number);
  const limite = new Date(Date.UTC(a, m - 7, 1)).toISOString().slice(0, 7);
  const grupos = new Map();
  for (const l of lancs || []) {
    if (!l || !['despesa', 'receita'].includes(l.tipo) || l.categoria === 'fatura' || l.parcelas_total > 1) continue;
    const k = sem(l.estabelecimento || l.descricao); const d = String(l.data || '');
    if (!k || d.slice(0, 7) < limite) continue;
    const g = `${l.tipo}|${k}`; (grupos.get(g) || grupos.set(g, []).get(g)).push(l);
  }
  const out = [];
  for (const [g, arr] of grupos) {
    if (arr.some((l) => String(l.data).slice(0, 7) === mes)) continue; // já tem este mês (real ou previsto)
    const reais = arr.filter((l) => l.origem !== 'automatico');
    const meses = [...new Set(reais.map((l) => String(l.data).slice(0, 7)))].filter((x) => x < mes);
    if (meses.length < 3) continue;
    const med = reais.reduce((s, l) => s + Number(l.valor || 0), 0) / reais.length;
    if (!(med > 0) || !reais.every((l) => Math.abs(Number(l.valor) - med) <= med * 0.1)) continue;
    const ult = reais.slice().sort((x, y) => String(y.data).localeCompare(String(x.data)))[0];
    const dia = Math.min(Number(String(ult.data).slice(8, 10)) || 1, diasNoMes(mes));
    const data = `${mes}-${String(dia).padStart(2, '0')}`;
    if (data <= hoje) continue; // dia já passou e não veio: não invento gasto no passado
    out.push({ chave: g, data, tipo: ult.tipo, descricao: ult.descricao, estabelecimento: ult.estabelecimento || ult.descricao, valor: r2(med), categoria: ult.categoria || 'outros', instituicao: ult.instituicao || null, conta_ou_cartao: ult.conta_ou_cartao || null, meses: meses.length });
  }
  return out.sort((x, y) => x.data.localeCompare(y.data));
}

const RE_IGNORAR = /c[oó]digo|token|senha|verifica[cç][aã]o|promo|desconto|oferta|cashback dispon|limite dispon|fatura (fechou|dispon)|pr[eé]-aprovad|empr[eé]stimo dispon|ganhe|sorteio|investir|rendeu/i;
const RE_RECEITA = /receb|recebeu|entrou|cr[eé]dito (em|na) conta|dep[oó]sito|estorno|reembolso|devolu/i;
const RE_DESPESA = /compra|pagamento|pago|pix enviado|enviou|transfer[eê]ncia (enviada|realizada)|d[eé]bito|saque|aprovad|boleto/i;
const CAT_NOTIF = [[/ifood|rappi|restaur|lanch|padaria|mercado|supermerc|atacad|a[cç]ougue|hortifruti|burger|pizza|cafe/i, 'alimentacao'], [/uber|99|posto|shell|ipiranga|petrobras|combust|estacion|ped[aá]gio|metr[oô]|[oô]nibus/i, 'transporte'],
  [/farm[aá]cia|drogaria|droga|raia|pacheco|hospital|cl[ií]nica|laborat/i, 'saude'], [/netflix|spotify|disney|prime|youtube|hbo|globoplay|apple|google/i, 'assinaturas'], [/enel|light|cemig|copel|sabesp|claro|vivo|tim|oi |condom|aluguel/i, 'moradia'],
  [/amazon|mercado ?livre|shopee|magalu|americanas|renner|riachuelo|c&a|shein/i, 'compras']];
/** Categoria por palavra-chave (mesma tabela da notificação): o e-mail do Gmail já vem estruturado, sem categoria. */
function categoriaPorTexto(texto, tipo) {
  if (tipo === 'receita') return 'renda';
  return ((CAT_NOTIF.find(([re]) => re.test(String(texto || ''))) || [])[1] || 'outros');
}
/** Texto de notificação do banco -> lançamento (ou null quando não é movimento de dinheiro). */
function lerNotificacao(texto, hoje) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  const mv = /R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d+(?:[.,]\d{2})?)/i.exec(t);
  if (!mv || RE_IGNORAR.test(t)) return null;
  const valor = Number(mv[1].includes(',') ? mv[1].replace(/\./g, '').replace(',', '.') : mv[1]);
  if (!(valor > 0) || valor > 1e6) return null;
  const tipo = RE_RECEITA.test(t) ? 'receita' : RE_DESPESA.test(t) ? 'despesa' : null;
  if (!tipo) return null;
  const sobra = t.slice(mv.index + mv[0].length);
  const lugar = (/\b(?:em|no|na|para|pra|de)\s+([^.,;|]{2,60})/i.exec(sobra) || /\b(?:em|no|na|para|pra|de)\s+([^.,;|]{2,60}?)\s+(?:no valor|de R\$|R\$)/i.exec(t) || [])[1];
  const b0 = (/^([A-Za-zÀ-ú ]{2,25}):/.exec(t) || [])[1];
  const banco = b0 && !/pix|compra|transfer|pagamento|d[eé]bito/i.test(b0) ? b0 : null;
  const descricao = (lugar ? lugar.replace(/\b(foi|cart[aã]o|final \d+|aprovad[ao]|realizad[ao])\b.*$/i, '').trim() : '') || (tipo === 'receita' ? 'Dinheiro recebido' : 'Gasto no cartão/conta');
  const nome = /\bpix\b/i.test(t) && lugar ? `Pix ${tipo === 'receita' ? 'de' : 'para'} ${descricao}` : descricao;
  const categoria = tipo === 'receita' ? 'renda' : ((CAT_NOTIF.find(([re]) => re.test(t)) || [])[1] || 'outros');
  return { data: hoje, descricao: nome.slice(0, 120), estabelecimento: descricao.slice(0, 120), valor: r2(valor), tipo, categoria, instituicao: banco ? banco.trim() : null };
}

async function rotina(c, body) {
  const { base, agoraIso } = c;
  const hoje = prv.hojeDe(agoraIso);
  const cfgRef = base.collection('config').doc('automatico');
  const s = await cfgRef.get().catch(() => null);
  const cfg = (s && s.exists && s.data()) || {};
  if (cfg.ultimo_dia === hoje && !(body && body.forcar)) return [200, { ...(cfg.ultimo_resumo || {}), ja_rodou_hoje: true }];
  const res = { dia: hoje, em: agoraIso, contas_fixas: [], bancos: null, investimentos: null, notificacoes_hoje: 0 };
  // 1) contas fixas, assinaturas e entradas que se repetem
  const col = base.collection('lancamentos');
  const lancs = await c.listar(col);
  const criados = Object.fromEntries(Object.entries(cfg.criados || {}).filter(([k]) => k.slice(0, 7) >= hoje.slice(0, 7)));
  for (const f of fixasDoMes(lancs, hoje)) {
    const k = `${hoje.slice(0, 7)}|${f.chave}`;
    if (criados[k]) continue; // apagou o previsto: não volta este mês
    const id = 'auto-' + hash(k).slice(0, 18);
    await col.doc(id).set({ data: f.data, descricao: f.descricao, estabelecimento: f.estabelecimento, valor: f.valor, tipo: f.tipo, categoria: f.categoria, moeda: 'BRL', perfil: 'pf',
      instituicao: f.instituicao, conta_ou_cartao: f.conta_ou_cartao, documento: 'automatico', origem: 'automatico', criado_em: agoraIso });
    criados[k] = true;
    res.contas_fixas.push({ descricao: f.descricao, valor: f.valor, data: f.data, tipo: f.tipo });
  }
  // 2) bancos (Open Finance grátis do Meu Pluggy), se a pessoa ligou
  try {
    const plg = require('./pluggy');
    const st = await plg.agirPluggy('pluggy_status', {}, c);
    if (st && st[1] && st[1].conectado) {
      const r = await plg.agirPluggy('pluggy_sincronizar', {}, c);
      res.bancos = r && r[0] === 200 ? { ok: true, novos: r[1].novos || 0 } : { ok: false, erro: (r && r[1] && r[1].error) || 'não sincronizou' };
    }
  } catch { res.bancos = { ok: false, erro: 'banco não respondeu' }; }
  // 3) investimentos e patrimônio pela cotação/CDI (grava a foto do dia no histórico)
  try { const p = await require('./futuro').agirFuturo('patrimonio_resumo', {}, c); res.investimentos = p && p[1] && p[1].atualizacao; } catch { res.investimentos = null; }
  res.notificacoes_hoje = Number(cfg.notif_dia === hoje ? cfg.notif_qtd : 0) || 0;
  await cfgRef.set({ ...cfg, ultimo_dia: hoje, ultimo_resumo: res, criados });
  return [200, res];
}

async function agirAutomatico(acao, body, c) {
  if (acao === 'rotina_automatica') return rotina(c, body);
  if (acao === 'gmail_ingestao') {
    // Dono 10/12/2026: atualização automática pelo Gmail. O Google Apps Script (scripts/gmail-ingestao.gs, 1x por dia
    // às 7h) lê os e-mails do Itaú (conta corrente/cartão) e manda o movimento já estruturado para cá, pelo link
    // ?ingestao=<código> (o mesmo código secreto do link de captura; só o hash fica no banco). Nada aqui aceita
    // escrita sem esse código. O lançamento entra pelo mesmo caminho de validação do doc_confirmar
    // (normalizarLancamento) e nunca duplica: o id é o hash do conteúdo (idDe) e o total de uma fatura já gravada
    // é recusado. Investimentos NÃO passam por aqui: eles ficam na Inter e andam pela cotação (bolsai/Brapi).
    const doc = require('./documentos');
    const v = doc.normalizarLancamento(body, null);
    if (!v.ok) return [400, { error: v.motivo }];
    const item = v.item;
    const col = c.base.collection('lancamentos');
    const id = doc.idDe(item);
    const ja = await col.doc(id).get().catch(() => null);
    if (ja && ja.exists) return [200, { ok: true, repetido: true, id }];
    const { repeteFaturaGravada } = require('./duplicidade');
    if (repeteFaturaGravada(item, await c.listar(col))) return [409, { error: 'fatura já gravada (mesmo valor)' }];
    const regras = await doc.lerRegras(c.base).catch(() => ({}));
    if (!item.categoria || item.categoria === 'outros') item.categoria = categoriaPorTexto((item.descricao || '') + ' ' + (item.estabelecimento || ''), item.tipo);
    doc.aplicarRegras([item], regras);
    const hoje = prv.hojeDe(c.agoraIso);
    await col.doc(id).set({ ...item, status: prv.statusInicial(item.data, hoje), origem: 'gmail', conferir: true, criado_em: c.agoraIso });
    const aRef = c.base.collection('config').doc('automatico');
    const a = await aRef.get().catch(() => null); const ad = (a && a.exists && a.data()) || {};
    await aRef.set({ ...ad, gmail_ultima: c.agoraIso, gmail_qtd: (Number(ad.gmail_qtd) || 0) + 1 }).catch(() => null);
    return [200, { ok: true, id, lancamento: item }];
  }
  if (acao === 'automatico_status') {
    const s = await c.base.collection('config').doc('automatico').get().catch(() => null);
    const cfg = (s && s.exists && s.data()) || {};
    const cap = await c.base.collection('config').doc('captura').get().catch(() => null);
    const pl = await require('./pluggy').agirPluggy('pluggy_status', {}, c).catch(() => null);
    return [200, { ultimo: cfg.ultimo_resumo || null, captura_ligada: !!(cap && cap.exists && cap.data() && cap.data().hash), captura_ultima: (cap && cap.exists && cap.data() && cap.data().ultima) || null,
      gmail_ultima: cfg.gmail_ultima || null, gmail_qtd: Number(cfg.gmail_qtd) || 0,
      bancos_conectados: !!(pl && pl[1] && pl[1].conectado), bancos_configurado: !!(pl && pl[1] && pl[1].configurado) }];
  }
  if (acao === 'captura_link') {
    // Novo código secreto (o antigo para de funcionar). Só o hash fica no banco.
    const db = c.deps.db();
    if (!db) return [503, { error: 'Banco fora do ar agora.' }];
    const capRef = c.base.collection('config').doc('captura');
    const s = await capRef.get(); const velho = s && s.exists && s.data() && s.data().hash;
    if (velho) await db.collection('prumo_captura').doc(velho).delete().catch(() => null);
    if (body && body.desligar) { await capRef.set({ hash: null, desligado_em: c.agoraIso }); return [200, { ok: true, desligado: true }]; }
    const token = crypto.randomBytes(24).toString('hex');
    await db.collection('prumo_captura').doc(hash(token)).set({ uid: c.uid, criado_em: c.agoraIso });
    await capRef.set({ hash: hash(token), criado_em: c.agoraIso });
    return [200, { ok: true, token }];
  }
  if (acao === 'captura_notificacao') {
    const hoje = prv.hojeDe(c.agoraIso);
    const l = lerNotificacao(body && body.texto, hoje);
    if (!l) return [200, { ok: true, ignorado: true }];
    const regras = await require('./documentos').lerRegras(c.base).catch(() => ({}));
    require('./documentos').aplicarRegras([l], regras);
    const id = 'nt-' + hash(`${hoje}|${sem(body.texto)}`).slice(0, 18); // a mesma notificação 2x não duplica
    const col = c.base.collection('lancamentos');
    const ja = await col.doc(id).get().catch(() => null);
    if (ja && ja.exists) return [200, { ok: true, repetido: true }];
    await col.doc(id).set({ ...l, moeda: 'BRL', perfil: 'pf', documento: 'notificacao', origem: 'notificacao', conferir: true, criado_em: c.agoraIso });
    const capRef = c.base.collection('config').doc('captura');
    const s = await capRef.get().catch(() => null);
    await capRef.set({ ...((s && s.exists && s.data()) || {}), ultima: c.agoraIso }).catch(() => null);
    const aRef = c.base.collection('config').doc('automatico');
    const a = await aRef.get().catch(() => null); const ad = (a && a.exists && a.data()) || {};
    await aRef.set({ ...ad, notif_dia: hoje, notif_qtd: (ad.notif_dia === hoje ? Number(ad.notif_qtd) || 0 : 0) + 1 }).catch(() => null);
    return [200, { ok: true, id, lancamento: l }];
  }
  return null;
}

/** Código secreto do link -> uid (ou null). */
async function donoDoCodigo(db, token) {
  if (!db || !/^[a-f0-9]{48}$/.test(String(token || ''))) return null;
  const s = await db.collection('prumo_captura').doc(hash(token)).get().catch(() => null);
  return s && s.exists && s.data() && s.data().uid ? s.data().uid : null;
}

module.exports = { agirAutomatico, fixasDoMes, lerNotificacao, donoDoCodigo };
