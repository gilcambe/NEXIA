'use strict';
// KERNEX MCP (#4430, dono 05/12/2026): uma porta só para assistentes de IA (Meta Muse, Claude, ChatGPT) usarem os apps
// da KERNEX em nome da própria pessoa. Fase 1: Finance e Body Coach.
// - MCP por "Streamable HTTP" (POST /mcp com JSON-RPC), sem SSE.
// - Login por OAuth 2.1 + PKCE (S256) + registro dinâmico de cliente: a pessoa entra com a conta KERNEX (Google/Firebase)
//   e aperta "Permitir". Códigos e tokens ficam só como hash no banco; cada chamada roda com o uid do dono do token.
// - Nada de regra de negócio nova: o Finance passa pelo agir() do prumo.js (que já grava a auditoria, origem "mcp").
const crypto = require('crypto');

const VERSOES = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const ACESSO_S = 3600; // 1 hora
const RENOVAR_S = 30 * 86400; // 30 dias
const CODIGO_S = 300; // 5 minutos

const deps = {
  db: () => require('./firebase-init').db,
  verificar: async (idToken) => {
    const { verifyBearerToken } = require('./middleware');
    return verifyBearerToken({ headers: { authorization: 'Bearer ' + idToken } });
  },
  agirFinance: (uid, body) => require('./prumo').agir(uid, body, { origem: 'mcp' }),
  bcBloqueado: (db, uid) => require('./body-coach/acesso').estaBloqueado(db, uid, {}),
  agora: () => Date.now(),
};

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const aleatorio = (n = 32) => crypto.randomBytes(n).toString('hex');
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function origemDe(event) {
  const h = event.headers || {};
  const host = String(h['x-forwarded-host'] || h.host || 'cortex.kernex.com.br').split(',')[0].trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return (local ? 'http://' : 'https://') + host;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
};
const json = (statusCode, body, extra = {}) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS, ...extra }, body: JSON.stringify(body) });

// redirect_uri aceito: https, ou http só no próprio computador (clientes de desktop).
function redirectValido(u) {
  try {
    const x = new URL(u);
    if (x.hash) return false;
    if (x.protocol === 'https:') return true;
    return x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
  } catch { return false; }
}

function lerCorpo(event) {
  const raw = String(event.body || '');
  const tipo = String((event.headers || {})['content-type'] || '');
  if (/x-www-form-urlencoded/.test(tipo)) return Object.fromEntries(new URLSearchParams(raw));
  try { const j = JSON.parse(raw || '{}'); return j && typeof j === 'object' ? j : {}; } catch { return null; }
}

// ---------- OAuth ----------
function metadadosServidor(origem) {
  return {
    issuer: origem,
    authorization_endpoint: origem + '/mcp/authorize',
    token_endpoint: origem + '/mcp/token',
    registration_endpoint: origem + '/mcp/register',
    revocation_endpoint: origem + '/mcp/revoke',
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_basic', 'client_secret_post'],
    scopes_supported: ['kernex'],
  };
}
const metadadosRecurso = (origem) => ({ resource: origem + '/mcp', authorization_servers: [origem], scopes_supported: ['kernex'], bearer_methods_supported: ['header'], resource_name: 'KERNEX' });

async function registrar(db, corpo, agora) {
  const uris = Array.isArray(corpo && corpo.redirect_uris) ? corpo.redirect_uris.map(String).slice(0, 10) : [];
  if (!uris.length || !uris.every(redirectValido)) return json(400, { error: 'invalid_redirect_uri', error_description: 'redirect_uris precisa ter endereços https.' });
  const client_id = 'kx-' + aleatorio(16);
  const nome = texto(corpo.client_name, 80) || 'Assistente de IA';
  await db.collection('mcp_clientes').doc(client_id).set({ redirect_uris: uris, nome, criado_em: new Date(agora).toISOString() });
  return json(201, { client_id, client_name: nome, redirect_uris: uris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], client_id_issued_at: Math.floor(agora / 1000) });
}

// Clientes fixos: assistentes que não fazem registro dinâmico e pedem um "ID do cliente" (o Meta Muse, 05/12/2026).
// Cliente público (sem segredo) e com PKCE obrigatório; só volta para endereços https dos domínios da própria empresa.
const CLIENTES_FIXOS = {
  'kernex-muse': { nome: 'Meta Muse', dominios: ['muse.ai', 'meta.ai', 'meta.com', 'facebook.com', 'instagram.com', 'whatsapp.com'] },
};
function hostDoDominio(u, dominios) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && !x.hash && dominios.some((d) => x.hostname === d || x.hostname.endsWith('.' + d));
  } catch { return false; }
}

async function clienteDe(db, clientId, redirectUri) {
  const fixo = CLIENTES_FIXOS[String(clientId || '')];
  if (fixo) {
    if (hostDoDominio(redirectUri, fixo.dominios)) return { nome: fixo.nome };
    let host = ''; try { host = new URL(redirectUri).hostname; } catch { /* inválido */ }
    console.warn('[kernex-mcp] redirect recusado para', clientId, host.slice(0, 80));
    return null;
  }
  if (!/^kx-[a-f0-9]{32}$/.test(String(clientId || ''))) return null;
  const s = await db.collection('mcp_clientes').doc(clientId).get().catch(() => null);
  const c = s && s.exists ? s.data() : null;
  if (!c || !Array.isArray(c.redirect_uris) || !c.redirect_uris.includes(redirectUri)) return null;
  return c;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function paginaAutorizar(nomeCliente) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>KERNEX: permitir acesso</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{max-width:420px;padding:28px;background:#1e293b;border-radius:16px;margin:16px}h1{font-size:1.3rem;margin:0 0 12px}
ul{padding-left:20px;line-height:1.6}button{width:100%;padding:14px;border-radius:10px;border:0;font-size:1rem;margin-top:10px;cursor:pointer}
#sim{background:#22c55e;color:#0f172a;font-weight:700}#nao{background:#334155;color:#e2e8f0}#entrar{background:#e2e8f0;color:#0f172a;font-weight:700}
#msg{color:#fca5a5;min-height:1.2em}.oculto{display:none}</style></head><body><main>
<h1>Permitir que <b>${esc(nomeCliente)}</b> use sua conta KERNEX?</h1>
<p>Ele poderá, em seu nome:</p>
<ul><li><b>Finance</b>: ver resumo do mês, lançamentos, contas e investimentos, e lançar gastos.</li>
<li><b>Body Coach</b>: ver sua semana de treinos e evolução.</li></ul>
<p>Você pode desligar quando quiser em Finance › Perfil (ou pedindo ao suporte).</p>
<p id="quem"></p>
<button id="entrar" class="oculto">Entrar com Google</button>
<div id="botoes" class="oculto"><button id="sim">Permitir</button><button id="nao">Não permitir</button></div>
<p id="msg"></p></main>
<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>
<script>
(async function () {
  var $ = function (i) { return document.getElementById(i); };
  var p = new URLSearchParams(location.search);
  function msg(t) { $('msg').textContent = t || ''; }
  var cfg;
  try { var r = await fetch('/api/firebase-config'); cfg = await r.json(); if (!cfg.apiKey) throw 0; } catch (e) { msg('Não consegui conectar. Tente de novo.'); return; }
  if (!firebase.apps.length) firebase.initializeApp(cfg);
  var auth = firebase.auth();
  auth.getRedirectResult().catch(function (e) { msg('Não consegui entrar (' + (e && e.code) + ').'); });
  $('entrar').onclick = async function () {
    msg('');
    try { await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
    catch (e) { if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider()); else if (!(e && e.code === 'auth/popup-closed-by-user')) msg('Não consegui entrar (' + (e && e.code) + ').'); }
  };
  async function responder(permitir) {
    msg(''); $('sim').disabled = $('nao').disabled = true;
    try {
      var u = auth.currentUser; var tok = u ? await u.getIdToken() : '';
      var r = await fetch('/mcp/authorize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id_token: tok, permitir: permitir, client_id: p.get('client_id'), redirect_uri: p.get('redirect_uri'), code_challenge: p.get('code_challenge'), code_challenge_method: p.get('code_challenge_method'), state: p.get('state'), resource: p.get('resource') }) });
      var j = await r.json();
      if (j.redirect) { location.href = j.redirect; return; }
      msg(j.error_description || j.error || 'Algo deu errado.');
    } catch (e) { msg('Sem internet agora. Tente de novo.'); }
    $('sim').disabled = $('nao').disabled = false;
  }
  $('sim').onclick = function () { responder(true); };
  $('nao').onclick = function () { responder(false); };
  auth.onAuthStateChanged(function (u) {
    $('entrar').classList.toggle('oculto', !!u); $('botoes').classList.toggle('oculto', !u);
    $('quem').textContent = u ? 'Conta: ' + (u.email || u.displayName || '') : 'Primeiro, entre com a mesma conta Google do app.';
  });
})();
</script></body></html>`;
}

async function autorizarGet(db, event) {
  const q = event.queryStringParameters || {};
  if (q.response_type !== 'code') return json(400, { error: 'unsupported_response_type' });
  const c = await clienteDe(db, q.client_id, q.redirect_uri);
  if (!c) return json(400, { error: 'invalid_client', error_description: 'Cliente ou endereço de retorno desconhecido.' });
  if (q.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(String(q.code_challenge || ''))) { console.warn('[kernex-mcp] sem PKCE S256:', String(q.client_id || '').slice(0, 40)); return json(400, { error: 'invalid_request', error_description: 'PKCE S256 é obrigatório.' }); }
  return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' }, body: paginaAutorizar(c.nome) };
}

function comParametros(u, params) {
  const x = new URL(u);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') x.searchParams.set(k, v);
  return x.toString();
}

async function autorizarPost(db, corpo, agora, origem) {
  const c = await clienteDe(db, corpo.client_id, corpo.redirect_uri);
  if (!c) return json(400, { error: 'invalid_client', error_description: 'Cliente ou endereço de retorno desconhecido.' });
  if (corpo.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(String(corpo.code_challenge || ''))) return json(400, { error: 'invalid_request', error_description: 'PKCE S256 é obrigatório.' });
  const state = typeof corpo.state === 'string' ? corpo.state.slice(0, 500) : '';
  if (corpo.permitir !== true) return json(200, { redirect: comParametros(corpo.redirect_uri, { error: 'access_denied', state, iss: origem }) });
  const a = await deps.verificar(String(corpo.id_token || ''));
  if (!a || !a.ok || !a.uid) return json(401, { error: 'login_required', error_description: 'Entre com sua conta KERNEX primeiro.' });
  const code = aleatorio(32);
  await db.collection('mcp_codigos').doc(hash(code)).set({ uid: a.uid, client_id: corpo.client_id, redirect_uri: corpo.redirect_uri, code_challenge: corpo.code_challenge, expira: agora + CODIGO_S * 1000 });
  return json(200, { redirect: comParametros(corpo.redirect_uri, { code, state, iss: origem }) });
}

async function emitirTokens(db, uid, clientId, agora) {
  const access = 'kxa_' + aleatorio(32);
  const refresh = 'kxr_' + aleatorio(32);
  const col = db.collection('mcp_tokens');
  await col.doc(hash(access)).set({ uid, client_id: clientId, tipo: 'acesso', expira: agora + ACESSO_S * 1000 });
  await col.doc(hash(refresh)).set({ uid, client_id: clientId, tipo: 'renovar', expira: agora + RENOVAR_S * 1000 });
  return json(200, { access_token: access, token_type: 'Bearer', expires_in: ACESSO_S, refresh_token: refresh, scope: 'kernex' });
}

const erroToken = (error, d) => json(400, { error, error_description: d });

async function token(db, corpo, agora) {
  if (!corpo) return erroToken('invalid_request', 'Pedido inválido.');
  if (corpo.grant_type === 'authorization_code') {
    const code = String(corpo.code || '');
    if (!/^[a-f0-9]{64}$/.test(code)) return erroToken('invalid_grant', 'Código inválido.');
    const ref = db.collection('mcp_codigos').doc(hash(code));
    const s = await ref.get().catch(() => null);
    const c = s && s.exists ? s.data() : null;
    if (c) await ref.delete().catch(() => null); // código vale uma vez só
    if (!c || c.expira < agora) return erroToken('invalid_grant', 'Código vencido ou já usado.');
    if (c.client_id !== corpo.client_id || c.redirect_uri !== corpo.redirect_uri) return erroToken('invalid_grant', 'Cliente diferente do pedido.');
    const verif = String(corpo.code_verifier || '');
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verif) || b64url(crypto.createHash('sha256').update(verif).digest()) !== c.code_challenge) return erroToken('invalid_grant', 'PKCE não confere.');
    return emitirTokens(db, c.uid, c.client_id, agora);
  }
  if (corpo.grant_type === 'refresh_token') {
    const rt = String(corpo.refresh_token || '');
    if (!/^kxr_[a-f0-9]{64}$/.test(rt)) return erroToken('invalid_grant', 'Token de renovação inválido.');
    const ref = db.collection('mcp_tokens').doc(hash(rt));
    const s = await ref.get().catch(() => null);
    const t = s && s.exists ? s.data() : null;
    if (!t || t.tipo !== 'renovar' || t.expira < agora || (corpo.client_id && corpo.client_id !== t.client_id)) return erroToken('invalid_grant', 'Token de renovação vencido.');
    await ref.delete().catch(() => null); // troca a cada uso
    return emitirTokens(db, t.uid, t.client_id, agora);
  }
  return erroToken('unsupported_grant_type', 'Use authorization_code ou refresh_token.');
}

async function revogar(db, corpo) {
  const t = String((corpo && corpo.token) || '');
  if (/^kx[ar]_[a-f0-9]{64}$/.test(t)) await db.collection('mcp_tokens').doc(hash(t)).delete().catch(() => null);
  return json(200, {});
}

// Desligar tudo (pedido pelo app, com o login normal): apaga os tokens desta pessoa.
async function desligarTudo(db, uid) {
  const s = await db.collection('mcp_tokens').where('uid', '==', uid).get();
  let n = 0;
  for (const d of (s && s.docs) || []) { await d.ref.delete(); n++; }
  return n;
}

async function uidDoAcesso(db, event, agora) {
  const h = String((event.headers || {}).authorization || '');
  const m = h.match(/^Bearer\s+(kxa_[a-f0-9]{64})$/);
  if (!m) return null;
  const s = await db.collection('mcp_tokens').doc(hash(m[1])).get().catch(() => null);
  const t = s && s.exists ? s.data() : null;
  return t && t.tipo === 'acesso' && t.expira >= agora ? t.uid : null;
}

// ---------- Ferramentas ----------
const MES_RE = /^\d{4}-\d{2}$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const CATS = ['moradia', 'alimentacao', 'transporte', 'saude', 'educacao', 'familia', 'lazer', 'compras', 'assinaturas', 'financeiro', 'impostos', 'investimentos', 'renda', 'outros'];
const hojeBR = (agora) => new Date(agora - 3 * 3600000).toISOString().slice(0, 10);
const LEITURA = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const mesProp = { type: 'string', description: 'Mês no formato AAAA-MM. Vazio = mês atual.' };

const FERRAMENTAS = [
  { name: 'finance_resumo_mes', title: 'Finance: resumo do mês', description: 'Receitas, despesas, saldo e gastos por categoria de um mês no KERNEX Finance, mais o que ainda falta pagar e receber.', inputSchema: { type: 'object', properties: { mes: mesProp } }, annotations: LEITURA },
  { name: 'finance_lancamentos', title: 'Finance: lançamentos', description: 'Lista os lançamentos (gastos e entradas) de um mês, do mais novo para o mais antigo. Pode filtrar por categoria ou tipo.', inputSchema: { type: 'object', properties: { mes: mesProp, categoria: { type: 'string', enum: CATS }, tipo: { type: 'string', enum: ['despesa', 'receita'] }, limite: { type: 'integer', minimum: 1, maximum: 100, default: 30 } } }, annotations: LEITURA },
  { name: 'finance_contas_do_mes', title: 'Finance: contas a pagar e receber', description: 'Contas e recebimentos previstos do mês (o que ainda vai acontecer), com totais a pagar e a receber.', inputSchema: { type: 'object', properties: { mes: mesProp } }, annotations: LEITURA },
  { name: 'finance_investimentos', title: 'Finance: investimentos', description: 'Lista a carteira de investimentos com valor atual de cada item e o total.', inputSchema: { type: 'object', properties: {} }, annotations: LEITURA },
  { name: 'finance_lancar', title: 'Finance: lançar gasto ou entrada', description: 'Grava um gasto (despesa) ou uma entrada (receita) no KERNEX Finance. Confirme com a pessoa valor, descrição e data antes de gravar.', inputSchema: { type: 'object', required: ['valor', 'descricao', 'tipo'], properties: { valor: { type: 'number', exclusiveMinimum: 0, description: 'Valor em reais, positivo.' }, descricao: { type: 'string', description: 'O que foi (ex.: "Farmácia São João").' }, tipo: { type: 'string', enum: ['despesa', 'receita'] }, categoria: { type: 'string', enum: CATS }, data: { type: 'string', description: 'AAAA-MM-DD. Vazio = hoje.' } } }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: 'bodycoach_semana', title: 'Body Coach: minha semana', description: 'Treinos da semana no KERNEX Body Coach (quantos, minutos, calorias), últimos treinos e últimas medidas de peso/corpo.', inputSchema: { type: 'object', properties: {} }, annotations: LEITURA },
];

class ErroFerramenta extends Error {}
function checar([st, corpo]) {
  if (st >= 400) throw new ErroFerramenta((corpo && corpo.error) || 'Não consegui agora.');
  return corpo || {};
}
const lancCurto = (l) => ({ id: l.id, data: l.data, descricao: l.descricao, valor: l.valor, tipo: l.tipo, categoria: l.categoria, status: l.status, ...(l.conferir ? { conferir: true } : {}) });

// Tira fotos, links assinados e textos enormes antes de mandar para a IA.
function enxuto(o, nivel = 0) {
  if (Array.isArray(o)) return o.slice(0, 20).map((x) => enxuto(x, nivel + 1));
  if (!o || typeof o !== 'object') return typeof o === 'string' && o.length > 300 ? o.slice(0, 300) + '…' : o;
  if (nivel > 3) return undefined;
  const r = {};
  for (const [k, v] of Object.entries(o)) {
    if (/foto|photo|url|imagem|image|signed|base64|thumb|video|token|email|telefone|phone/i.test(k)) continue;
    if (typeof v === 'string' && /^data:/.test(v)) continue;
    const e = enxuto(v, nivel + 1);
    if (e !== undefined) r[k] = e;
  }
  return r;
}

async function chamarFerramenta(db, uid, nome, a, agora) {
  a = a && typeof a === 'object' ? a : {};
  const mes = texto(a.mes, 7);
  if (mes && !MES_RE.test(mes)) throw new ErroFerramenta('O mês precisa estar no formato AAAA-MM.');
  const mesAtual = mes || hojeBR(agora).slice(0, 7);
  switch (nome) {
    case 'finance_resumo_mes': {
      const r = checar(await deps.agirFinance(uid, { acao: 'lanc_listar', mes: mesAtual }));
      const receitas = Number(r.receitas) || 0; const despesas = Number(r.despesas) || 0;
      return { mes: mesAtual, receitas, despesas, saldo: Math.round((receitas - despesas) * 100) / 100, gastos_por_categoria: r.por_categoria || {}, a_pagar: r.a_pagar, a_receber: r.a_receber, lancamentos_no_mes: r.total || 0 };
    }
    case 'finance_lancamentos': {
      const r = checar(await deps.agirFinance(uid, { acao: 'lanc_listar', mes: mesAtual }));
      const limite = Math.min(100, Math.max(1, Number(a.limite) || 30));
      const lista = (r.lancamentos || []).filter((l) => (!a.categoria || l.categoria === a.categoria) && (!a.tipo || l.tipo === a.tipo));
      return { mes: mesAtual, total: lista.length, lancamentos: lista.slice(0, limite).map(lancCurto) };
    }
    case 'finance_contas_do_mes': {
      const r = checar(await deps.agirFinance(uid, { acao: 'previsto_resumo', mes: mesAtual }));
      return { mes: r.mes || mesAtual, a_pagar: r.a_pagar, a_receber: r.a_receber, itens: enxuto((r.itens || []).slice(0, 60)) };
    }
    case 'finance_investimentos': {
      const r = checar(await deps.agirFinance(uid, { acao: 'carteira_listar' }));
      const itens = (r.itens || []).map((i) => ({ nome: i.nome, tipo: i.tipo, banco: i.banco, ticker: i.ticker || undefined, quantidade: i.quantidade ?? undefined, valor: i.valor, rentabilidade_pct: i.rentabilidade_pct ?? undefined }));
      return { total: Math.round(itens.reduce((s, i) => s + (Number(i.valor) || 0), 0) * 100) / 100, itens };
    }
    case 'finance_lancar': {
      const valor = Number(a.valor);
      if (!(valor > 0) || valor > 10000000) throw new ErroFerramenta('O valor precisa ser maior que zero.');
      const descricao = texto(a.descricao, 120);
      if (!descricao) throw new ErroFerramenta('Diga o que foi (descrição).');
      if (!['despesa', 'receita'].includes(a.tipo)) throw new ErroFerramenta('Tipo precisa ser despesa ou receita.');
      const data = texto(a.data, 10) || hojeBR(agora);
      if (!DATA_RE.test(data)) throw new ErroFerramenta('A data precisa estar no formato AAAA-MM-DD.');
      const categoria = CATS.includes(a.categoria) ? a.categoria : (a.tipo === 'receita' ? 'renda' : 'outros');
      const r = checar(await deps.agirFinance(uid, { acao: 'doc_confirmar', nome: 'Assistente de IA', lancamentos: [{ valor, descricao, tipo: a.tipo, categoria, data, documento: 'assistente' }] }));
      if (r.rejeitados && r.rejeitados.length) throw new ErroFerramenta('Não gravei: ' + r.rejeitados[0].motivo + '.');
      return { ok: true, gravado: r.gravados > 0, ja_existia: r.ja_existiam > 0, lancamento: { data, descricao, valor, tipo: a.tipo, categoria } };
    }
    case 'bodycoach_semana': {
      if (await deps.bcBloqueado(db, uid)) throw new ErroFerramenta('O período grátis do Body Coach acabou. Abra o app para continuar.');
      const eu = await db.collection('bc_diretorio').doc(uid).get().catch(() => null);
      const d = eu && eu.exists ? eu.data() : {};
      const base = db.collection('bodycoach_users').doc(uid);
      const lista = async (col, campo, n) => { const s = await base.collection(col).orderBy(campo, 'desc').limit(n).get(); return s.docs.map((x) => x.data()); };
      const [treinos, medidas] = await Promise.all([lista('workouts', 'done_at', 10).catch(() => []), lista('progress_entries', 'taken_at', 5).catch(() => [])]);
      return { semana: enxuto(d.semana || null), ultimo_treino: d.ultimoTreino || null, ultimos_treinos: enxuto(treinos), ultimas_medidas: enxuto(medidas) };
    }
    default: return undefined;
  }
}

// ---------- MCP (JSON-RPC) ----------
const INSTRUCOES = 'Servidor da KERNEX. Ferramentas finance_* usam o KERNEX Finance da pessoa (valores em reais). bodycoach_* usam o KERNEX Body Coach. Antes de finance_lancar, confirme valor, descrição, tipo e data com a pessoa.';

async function rpc(db, uid, msg, agora) {
  const id = msg && msg.id;
  const resp = (result) => ({ jsonrpc: '2.0', id, result });
  const erro = (code, message) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return erro(-32600, 'Pedido inválido.');
  const notificacao = id === undefined;
  switch (msg.method) {
    case 'initialize': {
      const pedida = msg.params && msg.params.protocolVersion;
      return resp({ protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[1], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'kernex', title: 'KERNEX', version: '1.0.0' }, instructions: INSTRUCOES });
    }
    case 'ping': return resp({});
    case 'tools/list': return resp({ tools: FERRAMENTAS });
    case 'tools/call': {
      const p = msg.params || {};
      try {
        const r = await chamarFerramenta(db, uid, p.name, p.arguments, agora);
        if (r === undefined) return erro(-32602, 'Ferramenta desconhecida: ' + String(p.name).slice(0, 60));
        return resp({ content: [{ type: 'text', text: JSON.stringify(r) }], structuredContent: r, isError: false });
      } catch (e) {
        if (!(e instanceof ErroFerramenta)) console.error('[kernex-mcp] ferramenta', p.name, e && e.message);
        return resp({ content: [{ type: 'text', text: e instanceof ErroFerramenta ? e.message : 'Algo deu errado agora. Tente de novo.' }], isError: true });
      }
    }
    default:
      if (notificacao) return null; // notifications/initialized, cancelled etc.: nada a responder
      return erro(-32601, 'Método não suportado: ' + msg.method.slice(0, 60));
  }
}

const _limite = new Map();
function dentroDoLimite(uid, agora) {
  const e = _limite.get(uid);
  if (!e || agora - e.ini > 60000) { _limite.set(uid, { n: 1, ini: agora }); if (_limite.size > 5000) _limite.clear(); return true; }
  e.n++; return e.n <= 60;
}

async function mcp(db, event, agora, origem) {
  const uid = await uidDoAcesso(db, event, agora);
  if (!uid) {
    const h = String((event.headers || {}).authorization || '');
    console.warn('[kernex-mcp] /mcp sem acesso válido |', h ? h.split(' ')[0] + ' ' + (h.split(' ')[1] || '').slice(0, 4) : 'sem Authorization');
    return json(401, { error: 'invalid_token', error_description: 'Conecte sua conta KERNEX.' }, { 'WWW-Authenticate': `Bearer resource_metadata="${origem}/.well-known/oauth-protected-resource", scope="kernex"` });
  }
  if (!dentroDoLimite(uid, agora)) return json(429, { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Muitos pedidos seguidos. Aguarde um instante.' } });
  let corpo;
  try { corpo = JSON.parse(String(event.body || '')); } catch { return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido.' } }); }
  if (Array.isArray(corpo)) {
    const rs = (await Promise.all(corpo.slice(0, 20).map((m) => rpc(db, uid, m, agora)))).filter(Boolean);
    return rs.length ? json(200, rs) : { statusCode: 202, headers: { ...CORS }, body: '' };
  }
  const r = await rpc(db, uid, corpo, agora);
  return r ? json(200, r) : { statusCode: 202, headers: { ...CORS }, body: '' };
}

exports.handler = async (event) => {
  const metodo = String(event.httpMethod || '').toUpperCase();
  const caminho = String(event.path || '').replace(/\/+$/, '') || '/';
  if (metodo === 'OPTIONS') return { statusCode: 204, headers: { ...CORS }, body: '' };
  const origem = origemDe(event);
  const agora = deps.agora();
  try {
    if (caminho.startsWith('/.well-known/oauth-protected-resource')) return json(200, metadadosRecurso(origem), { 'Cache-Control': 'public, max-age=300' });
    if (caminho.startsWith('/.well-known/oauth-authorization-server') || caminho.startsWith('/.well-known/openid-configuration')) return json(200, metadadosServidor(origem), { 'Cache-Control': 'public, max-age=300' });
    const db = deps.db();
    if (!db) return json(503, { error: 'temporarily_unavailable' });
    if (caminho === '/mcp/register' && metodo === 'POST') return registrar(db, lerCorpo(event) || {}, agora);
    if (caminho === '/mcp/authorize' && metodo === 'GET') return autorizarGet(db, event);
    if (caminho === '/mcp/authorize' && metodo === 'POST') return autorizarPost(db, lerCorpo(event) || {}, agora, origem);
    if (caminho === '/mcp/token' && metodo === 'POST') {
      // Alguns clientes (o Meta Muse, 05/12/2026) mandam o ID do cliente no cabeçalho Basic, não no corpo.
      const corpo = lerCorpo(event);
      const basic = String((event.headers || {}).authorization || '').match(/^Basic\s+([A-Za-z0-9+/=]+)$/);
      if (corpo && basic && !corpo.client_id) {
        try { corpo.client_id = decodeURIComponent(Buffer.from(basic[1], 'base64').toString('utf8').split(':')[0]); } catch { /* ignora */ }
      }
      const r = await token(db, corpo, agora);
      const motivo = r.statusCode === 200 ? 'ok' : (JSON.parse(r.body).error_description || '');
      console.log('[kernex-mcp] token', corpo && String(corpo.grant_type || '').slice(0, 30), r.statusCode, motivo, '| campos:', corpo ? Object.keys(corpo).join(',').slice(0, 120) : '-', '| basic:', !!basic, '| cliente:', corpo ? String(corpo.client_id || '').slice(0, 20) : '');
      return r;
    }
    if (caminho === '/mcp/revoke' && metodo === 'POST') return revogar(db, lerCorpo(event));
    if (caminho === '/mcp/desligar' && metodo === 'POST') {
      const a = await deps.verificar(String((event.headers || {}).authorization || '').replace(/^Bearer\s+/, ''));
      if (!a || !a.ok) return json(401, { error: 'Entre com sua conta.' });
      return json(200, { ok: true, desligados: await desligarTudo(db, a.uid) });
    }
    if (caminho === '/mcp' && metodo === 'POST') return mcp(db, event, agora, origem);
    if (caminho === '/mcp') return json(405, { error: 'Use POST.' }, { Allow: 'POST, OPTIONS' });
    return json(404, { error: 'not_found' });
  } catch (e) {
    console.error('[kernex-mcp]', e && e.message);
    return json(500, { error: 'server_error' });
  }
};

exports.deps = deps;
exports.desligarTudo = desligarTudo;
exports.FERRAMENTAS = FERRAMENTAS;
